"""Module « Gestion documentaire ».

Circuit d'un document :

  Demande (Qualité)          en_attente_qualite
  Demande (responsable)      en_attente_examen        -> rejetee
  Rédaction                  en_cours_redaction
  1re vérification Qualité   en_revue_qualite         -> renvoi au rédacteur
  Vérification               en_cours_verification    -> renvoi au rédacteur
  Relecture rédacteur        verification_validee     -> remarque aux vérificateurs
  Signatures (doc figé)      en_signature             rédacteur(s) puis vérificateur(s)
  Vérifié                    verifie
  Approbation (directions)   en_attente_validation
  Approuvé                   valide
  Diffusé                    diffuse

Le service Qualité peut à tout moment commenter et bloquer le document :
tant qu'il est bloqué, aucune transition vers l'étape suivante n'est possible.
"""

import hashlib
from datetime import datetime, timedelta
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.domaine import check_email_autorise
from app.core.email import send_email
from app.core.models import Role, Service, Site, User, UserRole
from app.core.permissions import require_permission
from app.core.security import get_current_user, verify_password
from app.core.status_engine import TEMPLATES, ObjectType, change_status, notify
from app.documentaire.models import (
    Document,
    DocumentAssignment,
    DocumentComment,
    DocumentRead,
    DocumentRequest,
    DocumentSignature,
    DocumentTemplate,
    DocumentValidation,
    DocumentVerifierApproval,
    ValidationCircuit,
)
from app.documentaire.schemas import (
    NATURES_DEMANDE,
    TYPES_DOCUMENT,
    BlockRequest,
    CommentCreate,
    CommentOut,
    DashboardOut,
    DocumentAcceptRequest,
    DocumentApplicableOut,
    DocumentARevisierOut,
    DocumentDetailOut,
    DocumentRejectRequest,
    DocumentRequestCreate,
    DocumentRequestOut,
    DocumentRequestPendingOut,
    DocumentSearchResultOut,
    DocumentTemplateCreate,
    DocumentTemplateOut,
    DocumentTemplateUpdate,
    DocumentToDoOut,
    DraftSave,
    FicheOut,
    PublishRequest,
    QualiteReview,
    ReadStatusOut,
    RemarqueRequest,
    ServiceOut,
    SignatureConfirm,
    SignatureOut,
    ValidationCircuitCreate,
    ValidationCircuitOut,
    ValidationConfirm,
    ValidationOut,
)
from app.documentaire.export_word import DOCX_MEDIA_TYPE, generer_docx, nom_fichier
from app.documentaire.fiche import construire_fiche
from app.documentaire.templates_defaut import DEFAULT_TEMPLATES

router = APIRouter()

DIRECTION_ROLES = [
    "direction_generale",
    "direction_medicale",
    "direction_financiere",
    "direction_rh",
]

# Rôle « virtuel » utilisé dans document_validations pour les approbateurs
# désignés nominativement à l'examen de la demande.
ROLE_APPROBATEUR = "approbateur"

STATUTS_VERIFICATION = ["en_revue_qualite", "en_cours_verification", "verification_validee", "en_signature"]

# Délai de révision d'un document diffusé, et horizon d'alerte du tableau de bord
DUREE_VALIDITE = timedelta(days=365)
HORIZON_REVISION = timedelta(days=60)


# =====================================================================
# Fonctions utilitaires
# =====================================================================

def _notif(db: Session, user_id: int, template_name: str, objet: str, lien: str, email: bool = False):
    """Notification in-app (+ email si demandé) à un utilisateur."""
    user_email = None
    if email:
        user = db.query(User).filter(User.id == user_id).first()
        user_email = user.email if user else None
    notify(
        db,
        user_id=user_id,
        template_name=template_name,
        context={"objet": objet},
        lien=lien,
        send_email_too=email,
        user_email=user_email,
    )


def _qualite_user_ids(db: Session) -> set[int]:
    role = db.query(Role).filter(Role.nom == "qualite").first()
    if not role:
        return set()
    return {ur.user_id for ur in db.query(UserRole).filter(UserRole.role_id == role.id).all()}


def _notify_qualite(
    db: Session,
    template_name: str,
    objet: str,
    lien: str,
    exclude_ids: set | None = None,
):
    """Notifie (in-app) tous les détenteurs du rôle qualité."""
    for uid in _qualite_user_ids(db) - (exclude_ids or set()):
        _notif(db, uid, template_name, objet, lien)


def _email_service_qualite(template_name: str, objet: str):
    """Email à la boîte générique du service Qualité."""
    if not settings.qualite_service_email:
        return
    message = TEMPLATES.get(template_name, template_name).format(objet=objet)
    send_email(to=settings.qualite_service_email, subject=f"[QUALITE-UM6PH] {message}", body=message)


def _is_qualite(db: Session, current_user: User) -> bool:
    return (
        db.query(Role)
        .join(UserRole, UserRole.role_id == Role.id)
        .filter(UserRole.user_id == current_user.id, Role.nom == "qualite")
        .first()
        is not None
    )


def _check_is_qualite(db: Session, current_user: User):
    if not _is_qualite(db, current_user):
        raise HTTPException(status_code=403, detail="Action réservée au service Qualité")


def _user_role_names(db: Session, user: User) -> set[str]:
    role_ids = [ur.role_id for ur in user.roles]
    if not role_ids:
        return set()
    return {r.nom for r in db.query(Role).filter(Role.id.in_(role_ids)).all()}


def _get_document_or_404(db: Session, document_id: int) -> Document:
    document = db.query(Document).filter(Document.id == document_id).first()
    if not document:
        raise HTTPException(status_code=404, detail="Document introuvable")
    return document


def _get_assignment(db: Session, document_id: int, user_id: int, role_document: str):
    return (
        db.query(DocumentAssignment)
        .filter(
            DocumentAssignment.document_id == document_id,
            DocumentAssignment.user_id == user_id,
            DocumentAssignment.role_document == role_document,
        )
        .first()
    )


def _assigned_roles(db: Session, document_id: int, user_id: int) -> list[str]:
    assignments = (
        db.query(DocumentAssignment)
        .filter(
            DocumentAssignment.document_id == document_id,
            DocumentAssignment.user_id == user_id,
        )
        .all()
    )
    return [a.role_document for a in assignments]


def _assigned_users(db: Session, document_id: int, role_document: str) -> list[DocumentAssignment]:
    return (
        db.query(DocumentAssignment)
        .filter(
            DocumentAssignment.document_id == document_id,
            DocumentAssignment.role_document == role_document,
        )
        .all()
    )


def _assigned_user_ids(db: Session, document_id: int, role_document: str) -> set[int]:
    return {a.user_id for a in _assigned_users(db, document_id, role_document)}


def _check_is_redacteur(db: Session, document_id: int, current_user: User):
    if not _get_assignment(db, document_id, current_user.id, "redacteur"):
        raise HTTPException(
            status_code=403,
            detail="Seul un rédacteur assigné à ce document peut effectuer cette action",
        )


def _check_is_verificateur(db: Session, document_id: int, current_user: User):
    if not _get_assignment(db, document_id, current_user.id, "verificateur"):
        raise HTTPException(
            status_code=403,
            detail="Seul un vérificateur assigné à ce document peut effectuer cette action",
        )


def _check_statut(document: Document, *statuts: str):
    if document.statut not in statuts:
        raise HTTPException(
            status_code=400,
            detail=f"Action impossible : le document est au statut « {document.statut} »",
        )


def _check_not_blocked(document: Document):
    if document.bloque:
        raise HTTPException(
            status_code=400,
            detail=(
                "Document bloqué par le service Qualité jusqu'à application des remarques"
                + (f" : {document.motif_blocage}" if document.motif_blocage else "")
            ),
        )


def _transition(
    db: Session,
    document: Document,
    nouveau_statut: str,
    user: User,
    commentaire: str | None = None,
):
    """Valide la transition (lève 400 si interdite), l'historise, puis met à
    jour le statut du document."""
    change_status(
        db,
        object_type=ObjectType.document,
        object_id=document.id,
        ancien_statut=document.statut,
        nouveau_statut=nouveau_statut,
        user_id=user.id,
        commentaire=commentaire,
    )
    document.statut = nouveau_statut
    db.commit()


def _clear_verifier_approvals(db: Session, document_id: int):
    db.query(DocumentVerifierApproval).filter(
        DocumentVerifierApproval.document_id == document_id
    ).delete()
    db.commit()


def _get_request_or_404(db: Session, request_id: int) -> DocumentRequest:
    doc_request = db.query(DocumentRequest).filter(DocumentRequest.id == request_id).first()
    if not doc_request:
        raise HTTPException(status_code=404, detail="Demande introuvable")
    return doc_request


def _check_is_responsable(doc_request: DocumentRequest, current_user: User):
    if doc_request.responsable_id != current_user.id:
        raise HTTPException(
            status_code=403,
            detail="Seul le responsable du service peut examiner cette demande",
        )


def _responsable_for_service(db: Session, service_id: int) -> User | None:
    role = db.query(Role).filter(Role.nom == "responsable_service").first()
    if not role:
        return None
    ur = (
        db.query(UserRole)
        .filter(UserRole.role_id == role.id, UserRole.service_id == service_id)
        # Le responsable le plus récemment désigné remplace les précédents
        .order_by(UserRole.id.desc())
        .first()
    )
    return ur.user if ur else None


def _resolve_users(db: Session, emails: list[str]) -> list[User]:
    users: list[User] = []
    seen: set[int] = set()
    for raw in emails:
        email = raw.strip()
        if not email:
            continue
        check_email_autorise(email)
        user = db.query(User).filter(User.email == email).first()
        if not user:
            raise HTTPException(status_code=404, detail=f"Utilisateur introuvable : {email}")
        if user.id not in seen:
            users.append(user)
            seen.add(user.id)
    return users


def _noms_par_email(db: Session, emails: list[str]) -> dict[str, str]:
    """« Prénom Nom » de chaque email connu (affichage à l'examen des demandes)."""
    if not emails:
        return {}
    users = db.query(User).filter(User.email.in_(set(emails))).all()
    return {u.email: f"{u.prenom or ''} {u.nom or ''}".strip() or u.email for u in users}


def _check_all_signed(db: Session, document: Document) -> bool:
    assignments = (
        db.query(DocumentAssignment)
        .filter(
            DocumentAssignment.document_id == document.id,
            DocumentAssignment.role_document.in_(["redacteur", "verificateur"]),
        )
        .all()
    )
    required = {(a.user_id, a.role_document) for a in assignments}

    signatures = db.query(DocumentSignature).filter(DocumentSignature.document_id == document.id).all()
    signed = {(s.user_id, s.role_signataire) for s in signatures}

    return required.issubset(signed) and len(required) > 0


def _redacteurs_ont_signe(db: Session, document_id: int) -> bool:
    redacteurs = _assigned_user_ids(db, document_id, "redacteur")
    signed = {
        s.user_id
        for s in db.query(DocumentSignature)
        .filter(
            DocumentSignature.document_id == document_id,
            DocumentSignature.role_signataire == "redacteur",
        )
        .all()
    }
    return redacteurs.issubset(signed)


def _required_direction_roles(db: Session, type_document: str) -> list[str]:
    circuits = db.query(ValidationCircuit).filter(ValidationCircuit.type_document == type_document).all()
    return [c.role_direction for c in circuits]


def _required_approval_roles(db: Session, document: Document) -> set[str]:
    """Rôles devant approuver : ceux du circuit configuré pour le type, plus
    les approbateurs nominatifs éventuellement désignés à l'examen."""
    roles = set(_required_direction_roles(db, document.type_document))
    if _assigned_user_ids(db, document.id, "approbateur"):
        roles.add(ROLE_APPROBATEUR)
    return roles


def _approval_roles_of(db: Session, user: User, document: Document) -> set[str]:
    """Rôles d'approbation que l'utilisateur peut exercer sur ce document."""
    mine = _user_role_names(db, user) & set(_required_direction_roles(db, document.type_document))
    if _get_assignment(db, document.id, user.id, "approbateur"):
        mine.add(ROLE_APPROBATEUR)
    return mine


def _check_all_validated(db: Session, document: Document) -> bool:
    required_roles = _required_approval_roles(db, document)
    if not required_roles:
        return False
    validated_roles = {
        v.role_direction
        for v in db.query(DocumentValidation).filter(DocumentValidation.document_id == document.id).all()
    }
    return required_roles.issubset(validated_roles)


def _approbateur_user_ids(db: Session, document: Document) -> set[int]:
    ids = _assigned_user_ids(db, document.id, "approbateur")
    for role_nom in _required_direction_roles(db, document.type_document):
        role = db.query(Role).filter(Role.nom == role_nom).first()
        if role:
            ids |= {h.user_id for h in db.query(UserRole).filter(UserRole.role_id == role.id).all()}
    return ids


def _diffusion_service_ids(document: Document) -> set[int]:
    return {document.service_id} | set(document.services_diffusion or [])


def _users_of_services(db: Session, service_ids: set[int]) -> set[int]:
    if not service_ids:
        return set()
    return {
        ur.user_id
        for ur in db.query(UserRole).filter(UserRole.service_id.in_(service_ids)).all()
    }


def _detail(db: Session, document: Document, current_user: User) -> DocumentDetailOut:
    site_nom = (
        document.site.nom
        if document.site
        else (document.service.site.nom if document.service and document.service.site else None)
    )

    def emails(role: str) -> list[str]:
        return [a.user.email for a in _assigned_users(db, document.id, role)]

    verificateurs_ok = [
        a.user.email
        for a in db.query(DocumentVerifierApproval)
        .filter(DocumentVerifierApproval.document_id == document.id)
        .all()
    ]

    mes_signatures = [
        s.role_signataire
        for s in db.query(DocumentSignature)
        .filter(DocumentSignature.document_id == document.id, DocumentSignature.user_id == current_user.id)
        .all()
    ]
    mes_roles_approbation = _approval_roles_of(db, current_user, document)
    roles_deja_approuves = {
        v.role_direction
        for v in db.query(DocumentValidation).filter(DocumentValidation.document_id == document.id).all()
    }

    return DocumentDetailOut(
        id=document.id,
        intitule=document.intitule,
        type_document=document.type_document,
        statut=document.statut,
        contenu=document.contenu,
        perimetre=document.perimetre,
        confidentialite=document.confidentialite,
        site_nom=site_nom,
        service_nom=document.service.nom if document.service else None,
        verrouille=bool(document.verrouille),
        bloque=bool(document.bloque),
        motif_blocage=document.motif_blocage,
        version=document.version_courante or 1,
        date_diffusion=document.date_diffusion,
        documents_associes=document.documents_associes or [],
        services_diffusion=document.services_diffusion or [],
        mon_email=current_user.email,
        mes_roles=_assigned_roles(db, document.id, current_user.id),
        mes_signatures=mes_signatures,
        redacteurs_ont_signe=_redacteurs_ont_signe(db, document.id),
        approbation_attendue=bool(mes_roles_approbation - roles_deja_approuves),
        is_qualite=_is_qualite(db, current_user),
        is_approbateur=bool(mes_roles_approbation),
        redacteurs=emails("redacteur"),
        verificateurs=emails("verificateur"),
        verificateurs_ok=verificateurs_ok,
    )


# =====================================================================
# Référentiels (services, sites)
# =====================================================================

@router.get("/services", response_model=list[ServiceOut])
def list_services(
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    """Services, avec l'email du responsable rattaché (rempli par défaut et
    non modifiable dans le formulaire de demande)."""
    services = db.query(Service).order_by(Service.nom).all()
    result = []
    for s in services:
        responsable = _responsable_for_service(db, s.id)
        result.append(
            ServiceOut(
                id=s.id,
                nom=s.nom,
                site_id=s.site_id,
                responsable_email=responsable.email if responsable else None,
            )
        )
    return result


@router.get("/sites")
def list_sites(
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    sites = db.query(Site).all()
    return [{"id": s.id, "nom": s.nom} for s in sites]


# =====================================================================
# Demandes de documents
# =====================================================================

@router.post("/requests", response_model=DocumentRequestOut, status_code=201)
def create_request(
    payload: DocumentRequestCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Nouvelle demande : elle est soumise au service Qualité seul, qui
    l'accorde (-> responsable du service) ou la refuse."""
    if payload.nature not in NATURES_DEMANDE:
        raise HTTPException(status_code=400, detail=f"Nature invalide (attendu : {', '.join(NATURES_DEMANDE)})")
    if payload.type_document not in TYPES_DOCUMENT:
        raise HTTPException(status_code=400, detail="Type de document invalide")

    service = db.query(Service).filter(Service.id == payload.service_id).first()
    if not service:
        raise HTTPException(status_code=404, detail="Service introuvable")

    if payload.responsable_email:
        check_email_autorise(payload.responsable_email)
        responsable = db.query(User).filter(User.email == payload.responsable_email).first()
        if not responsable:
            raise HTTPException(
                status_code=404,
                detail=f"Aucun utilisateur avec l'email {payload.responsable_email}",
            )
    else:
        responsable = _responsable_for_service(db, service.id)
        if not responsable:
            raise HTTPException(
                status_code=400,
                detail=f"Aucun responsable n'est configuré pour le service « {service.nom} »",
            )

    redacteurs = ([current_user.email] if payload.demandeur_est_redacteur else []) + [
        str(e) for e in payload.redacteurs_supplementaires
    ]
    verificateurs = ([current_user.email] if payload.demandeur_est_verificateur else []) + [
        str(e) for e in payload.verificateur_emails
    ]
    # Vérifie dès maintenant que les comptes existent (retour immédiat au demandeur)
    redacteurs = [u.email for u in _resolve_users(db, redacteurs)]
    verificateurs = [u.email for u in _resolve_users(db, verificateurs)]

    document = Document(
        intitule=payload.intitule,
        type_document=payload.type_document,
        service_id=payload.service_id,
        site_id=service.site_id,
        statut="en_attente_qualite",
        document_parent_id=payload.document_parent_id,
    )
    db.add(document)
    db.commit()
    db.refresh(document)

    doc_request = DocumentRequest(
        document_id=document.id,
        nature=payload.nature,
        justification=payload.justification,
        demandeur_id=current_user.id,
        responsable_id=responsable.id,
        statut="en_attente_qualite",
        pieces_jointes=payload.pieces_jointes,
        demandeur_est_redacteur=payload.demandeur_est_redacteur,
        redacteurs_proposes=redacteurs,
        verificateurs_proposes=verificateurs,
    )
    db.add(doc_request)
    db.commit()
    db.refresh(doc_request)

    change_status(
        db,
        object_type=ObjectType.document,
        object_id=document.id,
        ancien_statut=None,
        nouveau_statut="en_attente_qualite",
        user_id=current_user.id,
    )

    objet = f"{payload.intitule} ({service.nom})"
    _notify_qualite(db, "nouvelle_demande", objet, "/documents/examen")
    _email_service_qualite("nouvelle_demande", objet)

    return doc_request


@router.get("/requests/pending", response_model=list[DocumentRequestPendingOut])
def list_pending_requests(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Demandes à examiner par l'utilisateur connecté : celles en attente du
    service Qualité (si Qualité) et celles transmises à ce responsable."""
    is_qualite = _is_qualite(db, current_user)

    requests = (
        db.query(DocumentRequest)
        .filter(DocumentRequest.statut.in_(["en_attente_qualite", "en_attente_examen"]))
        .order_by(DocumentRequest.date)
        .all()
    )

    results = []
    for r in requests:
        if r.statut == "en_attente_qualite" and not is_qualite:
            continue
        if r.statut == "en_attente_examen" and r.responsable_id != current_user.id:
            continue
        results.append(
            DocumentRequestPendingOut(
                id=r.id,
                document_id=r.document_id,
                intitule=r.document.intitule,
                nature=r.nature,
                type_document=r.document.type_document,
                justification=r.justification,
                demandeur_email=r.demandeur.email,
                date=r.date,
                etape="qualite" if r.statut == "en_attente_qualite" else "responsable",
                service_nom=r.document.service.nom,
                responsable_email=r.responsable.email,
                demandeur_est_redacteur=bool(r.demandeur_est_redacteur),
                demandeur_est_verificateur=r.demandeur.email in (r.verificateurs_proposes or []),
                redacteurs_proposes=r.redacteurs_proposes or [],
                verificateurs_proposes=r.verificateurs_proposes or [],
                noms=_noms_par_email(
                    db,
                    [r.demandeur.email, *(r.redacteurs_proposes or []), *(r.verificateurs_proposes or [])],
                ),
            )
        )
    return results


@router.patch("/requests/{request_id}/qualite-accept", response_model=DocumentRequestOut)
def qualite_accept_request(
    request_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Le service Qualité accorde la demande : elle est transmise au
    responsable du service."""
    _check_is_qualite(db, current_user)
    doc_request = _get_request_or_404(db, request_id)
    if doc_request.statut != "en_attente_qualite":
        raise HTTPException(status_code=400, detail="Cette demande a déjà été traitée par le service Qualité")

    document = doc_request.document
    _transition(db, document, "en_attente_examen", current_user)
    doc_request.statut = "en_attente_examen"
    db.commit()

    _notif(db, doc_request.responsable_id, "demande_accordee_qualite", document.intitule, "/documents/examen", email=True)

    db.refresh(doc_request)
    return doc_request


@router.patch("/requests/{request_id}/qualite-reject", response_model=DocumentRequestOut)
def qualite_reject_request(
    request_id: int,
    payload: DocumentRejectRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_is_qualite(db, current_user)
    if not payload.motif.strip():
        raise HTTPException(status_code=400, detail="Le motif de refus est obligatoire")

    doc_request = _get_request_or_404(db, request_id)
    if doc_request.statut != "en_attente_qualite":
        raise HTTPException(status_code=400, detail="Cette demande a déjà été traitée par le service Qualité")

    document = doc_request.document
    _transition(db, document, "rejetee", current_user, commentaire=payload.motif)
    doc_request.statut = "rejetee"
    doc_request.motif_rejet = payload.motif
    db.commit()

    objet = f"{document.intitule} (motif : {payload.motif})"
    notified = {doc_request.demandeur_id}
    _notif(db, doc_request.demandeur_id, "demande_rejetee", objet, "/documents/nouvelle-demande", email=True)
    # Le rédacteur proposé (s'il est différent du demandeur) est aussi informé
    for email in doc_request.redacteurs_proposes or []:
        user = db.query(User).filter(User.email == email).first()
        if user and user.id not in notified:
            _notif(db, user.id, "demande_rejetee", objet, "/documents/nouvelle-demande", email=True)
            notified.add(user.id)

    db.refresh(doc_request)
    return doc_request


@router.patch("/requests/{request_id}/accept", response_model=DocumentRequestOut)
def accept_request(
    request_id: int,
    payload: DocumentAcceptRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Le responsable du service accepte : il désigne rédacteur(s),
    vérificateur(s) et éventuellement approbateur(s)."""
    doc_request = _get_request_or_404(db, request_id)
    _check_is_responsable(doc_request, current_user)

    if doc_request.statut != "en_attente_examen":
        raise HTTPException(status_code=400, detail="Cette demande n'est pas en attente de votre examen")

    redacteurs = _resolve_users(db, payload.redacteur_emails)
    verificateurs = _resolve_users(db, payload.verificateur_emails)
    approbateurs = _resolve_users(db, payload.approbateur_emails)
    if not redacteurs:
        raise HTTPException(status_code=400, detail="Au moins un rédacteur est requis")
    if not verificateurs:
        raise HTTPException(status_code=400, detail="Au moins un vérificateur est requis")

    for role_document, users in (
        ("redacteur", redacteurs),
        ("verificateur", verificateurs),
        ("approbateur", approbateurs),
    ):
        for user in users:
            if not _get_assignment(db, doc_request.document_id, user.id, role_document):
                db.add(DocumentAssignment(document_id=doc_request.document_id, user_id=user.id, role_document=role_document))
    db.commit()

    document = doc_request.document
    _transition(db, document, "en_cours_redaction", current_user)
    doc_request.statut = "en_cours_redaction"
    db.commit()

    for user in redacteurs:
        _notif(db, user.id, "designation_redaction", document.intitule, f"/documents/{document.id}/redaction", email=True)
    for user in verificateurs:
        _notif(db, user.id, "designation_verification", document.intitule, "/documents/mes-documents", email=True)
    _notif(db, doc_request.demandeur_id, "demande_acceptee", document.intitule, "/documents/recherche")

    db.refresh(doc_request)
    return doc_request


@router.patch("/requests/{request_id}/reject", response_model=DocumentRequestOut)
def reject_request(
    request_id: int,
    payload: DocumentRejectRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Le responsable refuse : notification au demandeur + service Qualité."""
    doc_request = _get_request_or_404(db, request_id)
    _check_is_responsable(doc_request, current_user)

    if doc_request.statut != "en_attente_examen":
        raise HTTPException(status_code=400, detail="Cette demande n'est pas en attente de votre examen")
    if not payload.motif.strip():
        raise HTTPException(status_code=400, detail="Le motif de rejet est obligatoire")

    document = doc_request.document
    _transition(db, document, "rejetee", current_user, commentaire=payload.motif)
    doc_request.statut = "rejetee"
    doc_request.motif_rejet = payload.motif
    db.commit()

    objet = f"{document.intitule} (motif : {payload.motif})"
    _notif(db, doc_request.demandeur_id, "demande_rejetee", objet, "/documents/nouvelle-demande", email=True)
    _notify_qualite(
        db,
        "demande_rejetee_responsable",
        objet,
        "/documents/recherche",
        # Pas de notification à soi-même quand le responsable est le service Qualité
        exclude_ids={doc_request.demandeur_id, current_user.id},
    )

    db.refresh(doc_request)
    return doc_request


# =====================================================================
# Templates (réservé Qualité)
# =====================================================================

@router.get("/templates", response_model=list[DocumentTemplateOut])
def list_templates(
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    """Templates en base + templates par défaut pour les types non couverts."""
    templates = db.query(DocumentTemplate).all()
    covered = {t.type_document for t in templates}
    result = [DocumentTemplateOut.model_validate(t) for t in templates]
    for type_document, (nom, contenu) in DEFAULT_TEMPLATES.items():
        if type_document not in covered:
            result.append(
                DocumentTemplateOut(
                    id=0,
                    type_document=type_document,
                    nom=nom,
                    contenu_structure=contenu,
                    date_creation=datetime.utcnow(),
                )
            )
    return result


@router.post("/templates", response_model=DocumentTemplateOut, status_code=201)
def create_template(
    payload: DocumentTemplateCreate,
    db: Session = Depends(get_db),
    _=Depends(require_permission("documentaire", "manage_templates")),
):
    template = DocumentTemplate(**payload.model_dump())
    db.add(template)
    db.commit()
    db.refresh(template)
    return template


@router.patch("/templates/{template_id}", response_model=DocumentTemplateOut)
def update_template(
    template_id: int,
    payload: DocumentTemplateUpdate,
    db: Session = Depends(get_db),
    _=Depends(require_permission("documentaire", "manage_templates")),
):
    template = db.query(DocumentTemplate).filter(DocumentTemplate.id == template_id).first()
    if not template:
        raise HTTPException(status_code=404, detail="Template introuvable")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(template, field, value)
    db.commit()
    db.refresh(template)
    return template


@router.delete("/templates/{template_id}", status_code=204)
def delete_template(
    template_id: int,
    db: Session = Depends(get_db),
    _=Depends(require_permission("documentaire", "manage_templates")),
):
    template = db.query(DocumentTemplate).filter(DocumentTemplate.id == template_id).first()
    if not template:
        raise HTTPException(status_code=404, detail="Template introuvable")
    db.delete(template)
    db.commit()


# =====================================================================
# Routes à chemin fixe — DOIVENT rester avant /{document_id}
# =====================================================================

@router.get("/applicable", response_model=list[DocumentApplicableOut])
def list_applicable_documents(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Documents diffusés aux services de l'utilisateur connecté (service
    propriétaire + services destinataires choisis à la diffusion)."""
    service_ids = {ur.service_id for ur in current_user.roles if ur.service_id is not None}

    documents = db.query(Document).filter(Document.statut == "diffuse").all()
    if service_ids:
        documents = [d for d in documents if _diffusion_service_ids(d) & service_ids]

    read_ids = {
        r.document_id
        for r in db.query(DocumentRead).filter(DocumentRead.user_id == current_user.id).all()
    }

    return [
        DocumentApplicableOut(
            id=d.id,
            intitule=d.intitule,
            type_document=d.type_document,
            service_nom=d.service.nom,
            date_diffusion=d.date_diffusion,
            deja_lu=d.id in read_ids,
        )
        for d in documents
    ]


@router.get("/search", response_model=list[DocumentSearchResultOut])
def search_documents(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    keyword: str | None = None,
    type_document: str | None = None,
    service_id: int | None = None,
    site_id: int | None = None,
    auteur_email: str | None = None,
):
    """Recherche multicritère. Seuls les documents diffusés sont visibles
    par défaut, sauf pour Qualité qui voit tous les statuts."""
    is_qualite = _is_qualite(db, current_user)

    query = db.query(Document)

    if not is_qualite:
        query = query.filter(Document.statut == "diffuse")

    if keyword:
        query = query.filter(Document.intitule.ilike(f"%{keyword}%"))
    if type_document:
        query = query.filter(Document.type_document == type_document)
    if service_id:
        query = query.filter(Document.service_id == service_id)
    if site_id:
        query = query.filter(Document.site_id == site_id)

    documents = query.all()

    user_service_ids = {ur.service_id for ur in current_user.roles if ur.service_id is not None}

    results = []
    for d in documents:
        if d.confidentialite in ("restreint", "confidentiel") and not is_qualite:
            if d.service_id not in user_service_ids:
                continue

        redacteur_assignment = (
            db.query(DocumentAssignment)
            .filter(
                DocumentAssignment.document_id == d.id,
                DocumentAssignment.role_document == "redacteur",
            )
            .first()
        )
        doc_auteur_email = redacteur_assignment.user.email if redacteur_assignment else None

        if auteur_email and doc_auteur_email != auteur_email:
            continue

        results.append(
            DocumentSearchResultOut(
                id=d.id,
                intitule=d.intitule,
                type_document=d.type_document,
                service_nom=d.service.nom,
                statut=d.statut,
                auteur_email=doc_auteur_email,
            )
        )

    return results


@router.get("/mine", response_model=list[DocumentToDoOut])
def list_my_documents(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Documents qui attendent une action de l'utilisateur connecté
    (rédaction, vérification, signature, approbation)."""
    docs = (
        db.query(Document)
        .filter(
            Document.statut.in_(
                [
                    "en_cours_redaction",
                    "en_cours_verification",
                    "verification_validee",
                    "en_signature",
                    "en_attente_validation",
                ]
            )
        )
        .all()
    )

    results = []
    for d in docs:
        roles = _assigned_roles(db, d.id, current_user.id)
        action = None
        lien = None

        def signed_as(role: str) -> bool:
            return (
                db.query(DocumentSignature)
                .filter(
                    DocumentSignature.document_id == d.id,
                    DocumentSignature.user_id == current_user.id,
                    DocumentSignature.role_signataire == role,
                )
                .first()
                is not None
            )

        if d.statut == "en_cours_redaction" and "redacteur" in roles:
            action, lien = "Rédiger", f"/documents/{d.id}/redaction"

        elif d.statut == "en_cours_verification" and "verificateur" in roles:
            deja_ok = (
                db.query(DocumentVerifierApproval)
                .filter(
                    DocumentVerifierApproval.document_id == d.id,
                    DocumentVerifierApproval.user_id == current_user.id,
                )
                .first()
            )
            if not deja_ok:
                action, lien = "Vérifier", f"/documents/{d.id}/verification"

        elif d.statut == "verification_validee" and "redacteur" in roles:
            action, lien = "Soumettre pour signature", f"/documents/{d.id}/redaction"

        elif d.statut == "en_signature":
            if "redacteur" in roles and not signed_as("redacteur"):
                action, lien = "Signer", f"/documents/{d.id}/redaction"
            elif (
                "verificateur" in roles
                and not signed_as("verificateur")
                and _redacteurs_ont_signe(db, d.id)
            ):
                action, lien = "Signer", f"/documents/{d.id}/verification"

        elif d.statut == "en_attente_validation":
            mes_roles = _approval_roles_of(db, current_user, d)
            if mes_roles:
                deja = {
                    v.role_direction
                    for v in db.query(DocumentValidation)
                    .filter(DocumentValidation.document_id == d.id)
                    .all()
                }
                if mes_roles - deja:
                    action, lien = "Approuver", f"/documents/{d.id}/validation"

        if action:
            results.append(
                DocumentToDoOut(
                    id=d.id,
                    intitule=d.intitule,
                    type_document=d.type_document,
                    service_nom=d.service.nom,
                    statut=d.statut,
                    action_requise=action,
                    lien=lien,
                )
            )

    return results


@router.get("/dashboard", response_model=DashboardOut)
def get_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Statistiques documentaires — accès réservé au service Qualité."""
    _check_is_qualite(db, current_user)

    procedures_en_redaction = (
        db.query(Document)
        .filter(Document.type_document == "procedure", Document.statut == "en_cours_redaction")
        .count()
    )
    docs_en_verification = db.query(Document).filter(Document.statut.in_(STATUTS_VERIFICATION)).count()
    docs_en_validation = db.query(Document).filter(Document.statut == "en_attente_validation").count()
    procedures_diffusees = (
        db.query(Document)
        .filter(Document.type_document == "procedure", Document.statut == "diffuse")
        .count()
    )
    demandes_en_attente = (
        db.query(DocumentRequest)
        .filter(
            DocumentRequest.statut.in_(["en_attente_qualite", "en_attente_examen"]),
            DocumentRequest.nature.in_(["creation", "modification"]),
        )
        .count()
    )

    docs_diffuses = db.query(Document).filter(Document.statut == "diffuse").all()
    taux_total = 0.0
    nb_docs = 0
    for d in docs_diffuses:
        destinataires = _users_of_services(db, _diffusion_service_ids(d))
        if not destinataires:
            continue
        lecteurs = {
            r.user_id for r in db.query(DocumentRead).filter(DocumentRead.document_id == d.id).all()
        }
        taux_total += len(lecteurs & destinataires) / len(destinataires)
        nb_docs += 1
    taux_lecture_moyen = (taux_total / nb_docs) if nb_docs else 0.0

    limite = datetime.utcnow() + HORIZON_REVISION
    a_reviser = []
    for d in docs_diffuses:
        if d.type_document != "procedure" or not d.date_diffusion:
            continue
        echeance = d.date_diffusion + DUREE_VALIDITE
        if echeance <= limite:
            a_reviser.append(
                DocumentARevisierOut(
                    id=d.id,
                    intitule=d.intitule,
                    service_nom=d.service.nom,
                    date_diffusion=d.date_diffusion,
                    date_echeance=echeance,
                )
            )
    a_reviser.sort(key=lambda x: x.date_echeance)

    return DashboardOut(
        procedures_en_redaction=procedures_en_redaction,
        docs_en_verification=docs_en_verification,
        docs_en_validation=docs_en_validation,
        procedures_diffusees=procedures_diffusees,
        demandes_en_attente=demandes_en_attente,
        taux_lecture_moyen=round(taux_lecture_moyen, 2),
        procedures_a_reviser=a_reviser,
    )


@router.get("/validation-circuits", response_model=list[ValidationCircuitOut])
def list_validation_circuits(
    db: Session = Depends(get_db),
    _=Depends(require_permission("documentaire", "manage_validation_circuits")),
):
    return db.query(ValidationCircuit).all()


@router.post("/validation-circuits", response_model=ValidationCircuitOut, status_code=201)
def create_validation_circuit(
    payload: ValidationCircuitCreate,
    db: Session = Depends(get_db),
    _=Depends(require_permission("documentaire", "manage_validation_circuits")),
):
    if payload.role_direction not in DIRECTION_ROLES:
        raise HTTPException(status_code=400, detail=f"role_direction doit être l'un de {DIRECTION_ROLES}")

    circuit = ValidationCircuit(type_document=payload.type_document, role_direction=payload.role_direction)
    db.add(circuit)
    db.commit()
    db.refresh(circuit)
    return circuit


@router.delete("/validation-circuits/{circuit_id}", status_code=204)
def delete_validation_circuit(
    circuit_id: int,
    db: Session = Depends(get_db),
    _=Depends(require_permission("documentaire", "manage_validation_circuits")),
):
    circuit = db.query(ValidationCircuit).filter(ValidationCircuit.id == circuit_id).first()
    if not circuit:
        raise HTTPException(status_code=404, detail="Circuit introuvable")
    db.delete(circuit)
    db.commit()


# =====================================================================
# Document : lecture, rédaction
# =====================================================================

@router.get("/{document_id}", response_model=DocumentDetailOut)
def get_document(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    document = _get_document_or_404(db, document_id)
    _check_can_view(db, document, current_user)
    return _detail(db, document, current_user)


def _check_can_view(db: Session, document: Document, current_user: User):
    if document.statut == "obsolete":
        is_qualite = _is_qualite(db, current_user)
        is_redacteur = _get_assignment(db, document.id, current_user.id, "redacteur") is not None
        if not is_qualite and not is_redacteur:
            raise HTTPException(
                status_code=403,
                detail="Document obsolète : accès restreint au service Qualité et au rédacteur, en lecture seule",
            )


@router.get("/{document_id}/fiche", response_model=FicheOut)
def get_fiche(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """En-tête et tableaux des modèles Word (code, version, DMJ, historique,
    validation, documents associés), remplis à partir des données."""
    document = _get_document_or_404(db, document_id)
    _check_can_view(db, document, current_user)
    return construire_fiche(db, document)


@router.get("/{document_id}/export-word")
def export_word(
    document_id: int,
    associe: int | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Télécharge le document au format Word, généré à partir du modèle
    officiel de son type. `associe` (1, 2, …) exporte un document associé
    de la procédure avec son propre modèle."""
    document = _get_document_or_404(db, document_id)
    _check_can_view(db, document, current_user)
    fiche = construire_fiche(db, document)

    if associe is None:
        type_document, titre, code, contenu = (
            document.type_document,
            fiche.titre,
            fiche.code,
            document.contenu,
        )
    else:
        associes = document.documents_associes or []
        if not 1 <= associe <= len(associes):
            raise HTTPException(status_code=404, detail="Document associé introuvable")
        a = associes[associe - 1]
        info = fiche.associes[associe - 1]
        type_document, titre, code, contenu = a.get("type_document", ""), info.titre, info.code, a.get("contenu")

    contenu_docx = generer_docx(
        type_document=type_document,
        titre=titre,
        code=code,
        version=fiche.version,
        dmj=fiche.dmj,
        contenu=contenu,
        fiche=fiche,
    )
    nom = nom_fichier(code, titre)
    return Response(
        content=contenu_docx,
        media_type=DOCX_MEDIA_TYPE,
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{quote(nom)}"},
    )


@router.patch("/{document_id}/draft", response_model=DocumentDetailOut)
def save_draft(
    document_id: int,
    payload: DraftSave,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    document = _get_document_or_404(db, document_id)
    _check_is_redacteur(db, document_id, current_user)

    if document.verrouille or document.statut != "en_cours_redaction":
        raise HTTPException(status_code=400, detail="Le document n'est plus modifiable à cette étape")

    document.contenu = payload.contenu
    if payload.documents_associes is not None:
        if document.type_document != "procedure" and payload.documents_associes:
            raise HTTPException(status_code=400, detail="Seule une procédure peut contenir des documents associés")
        document.documents_associes = [d.model_dump() for d in payload.documents_associes]
    db.commit()
    db.refresh(document)
    return _detail(db, document, current_user)


@router.patch("/{document_id}/contenu", response_model=DocumentDetailOut)
def edit_contenu(
    document_id: int,
    payload: DraftSave,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Édition en ligne du contenu pendant la vérification : le service
    Qualité lors de sa vérification, le(s) vérificateur(s) lors de la leur."""
    document = _get_document_or_404(db, document_id)
    if document.verrouille:
        raise HTTPException(status_code=400, detail="Le document est figé et n'est plus modifiable")

    if document.statut == "en_revue_qualite":
        _check_is_qualite(db, current_user)
    elif document.statut == "en_cours_verification":
        if not _get_assignment(db, document_id, current_user.id, "verificateur"):
            raise HTTPException(status_code=403, detail="Vous n'êtes pas vérificateur de ce document")
    else:
        raise HTTPException(status_code=400, detail="Le document n'est pas modifiable à cette étape")

    if payload.contenu == (document.contenu or ""):
        return _detail(db, document, current_user)

    document.contenu = payload.contenu
    if document.statut == "en_cours_verification":
        # Le contenu a changé : les validations déjà données portaient sur
        # l'ancienne version, chaque vérificateur doit revalider.
        _clear_verifier_approvals(db, document_id)
    db.add(
        DocumentComment(
            document_id=document_id,
            user_id=current_user.id,
            contenu="[Modification du contenu] Le document a été modifié en ligne.",
        )
    )
    db.commit()
    db.refresh(document)
    return _detail(db, document, current_user)


@router.patch("/{document_id}/submit-review", response_model=DocumentDetailOut)
def submit_review(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Le rédacteur soumet pour vérification : la 1re vérification est
    faite par le service Qualité."""
    document = _get_document_or_404(db, document_id)
    _check_is_redacteur(db, document_id, current_user)
    _check_statut(document, "en_cours_redaction")
    _check_not_blocked(document)

    _transition(db, document, "en_revue_qualite", current_user)
    _notify_qualite(db, "revue_qualite", document.intitule, f"/documents/{document.id}/verification")

    db.refresh(document)
    return _detail(db, document, current_user)


@router.patch("/{document_id}/qualite-review", response_model=DocumentDetailOut)
def qualite_review(
    document_id: int,
    payload: QualiteReview,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Revue Qualité : renvoyer au rédacteur pour modification, ou
    transmettre aux vérificateurs."""
    _check_is_qualite(db, current_user)
    document = _get_document_or_404(db, document_id)
    _check_statut(document, "en_revue_qualite")

    if payload.commentaire and payload.commentaire.strip():
        db.add(DocumentComment(document_id=document_id, user_id=current_user.id, contenu=payload.commentaire.strip()))
        db.commit()

    if payload.action == "renvoyer":
        _transition(db, document, "en_cours_redaction", current_user, commentaire=payload.commentaire)
        for uid in _assigned_user_ids(db, document_id, "redacteur"):
            _notif(db, uid, "retour_redacteur", document.intitule, f"/documents/{document.id}/redaction", email=True)
    elif payload.action == "transmettre":
        _check_not_blocked(document)
        _clear_verifier_approvals(db, document_id)
        _transition(db, document, "en_cours_verification", current_user)
        for uid in _assigned_user_ids(db, document_id, "verificateur"):
            _notif(db, uid, "a_verifier", document.intitule, f"/documents/{document.id}/verification", email=True)
    else:
        raise HTTPException(status_code=400, detail="Action inconnue (attendu : renvoyer ou transmettre)")

    db.refresh(document)
    return _detail(db, document, current_user)


# =====================================================================
# Vérification
# =====================================================================

@router.get("/{document_id}/comments", response_model=list[CommentOut])
def list_comments(
    document_id: int,
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    comments = (
        db.query(DocumentComment)
        .filter(DocumentComment.document_id == document_id)
        .order_by(DocumentComment.date)
        .all()
    )
    return [
        CommentOut(id=c.id, user_email=c.user.email, contenu=c.contenu, date=c.date)
        for c in comments
    ]


@router.post("/{document_id}/comments", response_model=CommentOut, status_code=201)
def add_comment(
    document_id: int,
    payload: CommentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Commentaire / remarque. Destinataires selon l'auteur :
    vérificateur -> rédacteur(s) + Qualité ; rédacteur -> vérificateur(s) + Qualité ;
    Qualité -> rédacteur(s) + vérificateur(s) ; approbateur -> vérificateur(s) + Qualité."""
    document = _get_document_or_404(db, document_id)
    if not payload.contenu.strip():
        raise HTTPException(status_code=400, detail="Le commentaire est vide")

    roles = _assigned_roles(db, document_id, current_user.id)
    is_qualite = _is_qualite(db, current_user)
    is_approbateur = bool(_approval_roles_of(db, current_user, document))
    if not roles and not is_qualite and not is_approbateur:
        raise HTTPException(status_code=403, detail="Vous n'intervenez pas sur ce document")

    comment = DocumentComment(document_id=document_id, user_id=current_user.id, contenu=payload.contenu.strip())
    db.add(comment)
    db.commit()
    db.refresh(comment)

    redacteurs = _assigned_user_ids(db, document_id, "redacteur")
    verificateurs = _assigned_user_ids(db, document_id, "verificateur")
    qualite = _qualite_user_ids(db)

    if is_qualite:
        destinataires = redacteurs | verificateurs
    elif "verificateur" in roles:
        destinataires = redacteurs | qualite
    elif "redacteur" in roles:
        destinataires = verificateurs | qualite
    else:  # approbateur / direction
        destinataires = verificateurs | qualite

    for uid in destinataires - {current_user.id}:
        lien = (
            f"/documents/{document.id}/redaction"
            if uid in redacteurs
            else f"/documents/{document.id}/verification"
        )
        _notif(db, uid, "remarque_document", document.intitule, lien)

    return CommentOut(id=comment.id, user_email=current_user.email, contenu=comment.contenu, date=comment.date)


@router.patch("/{document_id}/return-to-author", response_model=DocumentDetailOut)
def return_to_author(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Le vérificateur renvoie le document au rédacteur (modifications) —
    le rédacteur et le service Qualité sont notifiés."""
    document = _get_document_or_404(db, document_id)
    _check_is_verificateur(db, document_id, current_user)
    _check_statut(document, "en_cours_verification", "verification_validee")

    _clear_verifier_approvals(db, document_id)
    _transition(db, document, "en_cours_redaction", current_user, commentaire="Retourné au rédacteur avec commentaires")

    for uid in _assigned_user_ids(db, document_id, "redacteur"):
        _notif(db, uid, "retour_redacteur", document.intitule, f"/documents/{document.id}/redaction", email=True)
    _notify_qualite(db, "retour_redacteur", document.intitule, f"/documents/{document.id}/verification")

    db.refresh(document)
    return _detail(db, document, current_user)


@router.post("/{document_id}/verifier-approve", response_model=DocumentDetailOut)
def verifier_approve(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """« Valider le document » côté vérificateur (aucune modification).
    Quand tous les vérificateurs ont validé, le document revient au
    rédacteur pour soumission à signature."""
    document = _get_document_or_404(db, document_id)
    _check_is_verificateur(db, document_id, current_user)
    _check_statut(document, "en_cours_verification")
    _check_not_blocked(document)

    exists = (
        db.query(DocumentVerifierApproval)
        .filter(
            DocumentVerifierApproval.document_id == document_id,
            DocumentVerifierApproval.user_id == current_user.id,
        )
        .first()
    )
    if exists:
        raise HTTPException(status_code=400, detail="Vous avez déjà validé ce document")

    db.add(DocumentVerifierApproval(document_id=document_id, user_id=current_user.id))
    db.commit()

    approuves = {
        a.user_id
        for a in db.query(DocumentVerifierApproval).filter(DocumentVerifierApproval.document_id == document_id).all()
    }
    if _assigned_user_ids(db, document_id, "verificateur").issubset(approuves):
        _transition(db, document, "verification_validee", current_user)
        for uid in _assigned_user_ids(db, document_id, "redacteur"):
            _notif(db, uid, "verification_validee", document.intitule, f"/documents/{document.id}/redaction", email=True)

    db.refresh(document)
    return _detail(db, document, current_user)


@router.patch("/{document_id}/submit-signature", response_model=DocumentDetailOut)
def submit_signature(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Le rédacteur juge le document conforme : il est figé et soumis aux
    signatures (Qualité, rédacteur(s) et vérificateur(s) l'ont validé)."""
    document = _get_document_or_404(db, document_id)
    _check_is_redacteur(db, document_id, current_user)
    _check_statut(document, "verification_validee")
    _check_not_blocked(document)

    document.verrouille = True
    _transition(db, document, "en_signature", current_user)

    for uid in _assigned_user_ids(db, document_id, "redacteur"):
        _notif(db, uid, "a_signer", document.intitule, f"/documents/{document.id}/redaction", email=True)

    db.refresh(document)
    return _detail(db, document, current_user)


@router.patch("/{document_id}/back-to-verifiers", response_model=DocumentDetailOut)
def back_to_verifiers(
    document_id: int,
    payload: RemarqueRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Le rédacteur a une remarque sur la vérification : elle est envoyée
    au(x) vérificateur(s), qui doivent revalider."""
    document = _get_document_or_404(db, document_id)
    _check_is_redacteur(db, document_id, current_user)
    _check_statut(document, "verification_validee")
    if not payload.commentaire.strip():
        raise HTTPException(status_code=400, detail="La remarque est obligatoire")

    db.add(DocumentComment(document_id=document_id, user_id=current_user.id, contenu=payload.commentaire.strip()))
    db.commit()

    _clear_verifier_approvals(db, document_id)
    _transition(db, document, "en_cours_verification", current_user, commentaire=payload.commentaire)

    for uid in _assigned_user_ids(db, document_id, "verificateur"):
        _notif(db, uid, "remarque_document", document.intitule, f"/documents/{document.id}/verification", email=True)

    db.refresh(document)
    return _detail(db, document, current_user)


# =====================================================================
# Blocage Qualité (à n'importe quelle étape)
# =====================================================================

@router.patch("/{document_id}/block", response_model=DocumentDetailOut)
def block_document(
    document_id: int,
    payload: BlockRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_is_qualite(db, current_user)
    document = _get_document_or_404(db, document_id)
    if not payload.motif.strip():
        raise HTTPException(status_code=400, detail="Les remarques à appliquer sont obligatoires")
    if document.statut in ("diffuse", "obsolete", "rejetee"):
        raise HTTPException(status_code=400, detail="Ce document ne peut plus être bloqué")

    document.bloque = True
    document.motif_blocage = payload.motif.strip()
    db.add(
        DocumentComment(
            document_id=document_id,
            user_id=current_user.id,
            contenu=f"[Blocage Qualité] {payload.motif.strip()}",
        )
    )
    db.commit()

    destinataires = _assigned_user_ids(db, document_id, "redacteur") | _assigned_user_ids(db, document_id, "verificateur")
    for uid in destinataires:
        _notif(db, uid, "document_bloque", f"{document.intitule} — {payload.motif.strip()}", f"/documents/{document.id}/verification", email=True)

    db.refresh(document)
    return _detail(db, document, current_user)


@router.patch("/{document_id}/unblock", response_model=DocumentDetailOut)
def unblock_document(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_is_qualite(db, current_user)
    document = _get_document_or_404(db, document_id)

    document.bloque = False
    document.motif_blocage = None
    db.commit()

    destinataires = _assigned_user_ids(db, document_id, "redacteur") | _assigned_user_ids(db, document_id, "verificateur")
    for uid in destinataires:
        _notif(db, uid, "document_debloque", document.intitule, f"/documents/{document.id}/verification")

    db.refresh(document)
    return _detail(db, document, current_user)


# =====================================================================
# Signatures (document figé) : rédacteur(s) puis vérificateur(s)
# =====================================================================

@router.post("/{document_id}/sign", response_model=SignatureOut, status_code=201)
def sign_document(
    document_id: int,
    payload: SignatureConfirm,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    document = _get_document_or_404(db, document_id)

    if not payload.nom_signature.strip():
        raise HTTPException(status_code=400, detail="Le nom de signature est requis")

    if not payload.certification:
        raise HTTPException(
            status_code=400,
            detail="Vous devez certifier avoir vérifié le document avant de signer",
        )

    if not current_user.password_hash or not verify_password(payload.password, current_user.password_hash):
        raise HTTPException(status_code=401, detail="Mot de passe incorrect — signature refusée")

    if document.statut != "en_signature":
        raise HTTPException(
            status_code=400,
            detail="Le document doit être soumis pour signature par le rédacteur avant d'être signé",
        )
    _check_not_blocked(document)

    def signed_as(role: str) -> bool:
        return (
            db.query(DocumentSignature)
            .filter(
                DocumentSignature.document_id == document_id,
                DocumentSignature.user_id == current_user.id,
                DocumentSignature.role_signataire == role,
            )
            .first()
            is not None
        )

    roles = _assigned_roles(db, document_id, current_user.id)
    if "redacteur" not in roles and "verificateur" not in roles:
        raise HTTPException(status_code=403, detail="Seul un rédacteur ou vérificateur assigné peut signer")

    role_signataire = None
    if "redacteur" in roles and not signed_as("redacteur"):
        role_signataire = "redacteur"
    elif "verificateur" in roles and not signed_as("verificateur"):
        if not _redacteurs_ont_signe(db, document_id):
            raise HTTPException(
                status_code=400,
                detail="Le(s) rédacteur(s) doivent signer avant le(s) vérificateur(s)",
            )
        role_signataire = "verificateur"

    if not role_signataire:
        raise HTTPException(status_code=400, detail="Vous avez déjà signé ce document")

    hash_contenu = hashlib.sha256((document.contenu or "").encode("utf-8")).hexdigest()

    signature = DocumentSignature(
        document_id=document_id,
        user_id=current_user.id,
        role_signataire=role_signataire,
        nom_signature=payload.nom_signature.strip(),
        hash_contenu=hash_contenu,
    )
    db.add(signature)
    db.commit()
    db.refresh(signature)

    # Tous les rédacteurs ont signé : c'est au tour des vérificateurs
    if role_signataire == "redacteur" and _redacteurs_ont_signe(db, document_id):
        for uid in _assigned_user_ids(db, document_id, "verificateur"):
            _notif(db, uid, "a_signer", document.intitule, f"/documents/{document.id}/verification", email=True)

    if _check_all_signed(db, document):
        _transition(db, document, "verifie", current_user)
        _notify_qualite(db, "document_verifie", document.intitule, "/documents/gestion")

    return SignatureOut(
        id=signature.id,
        user_email=current_user.email,
        role_signataire=signature.role_signataire,
        nom_signature=signature.nom_signature,
        date=signature.date,
    )


@router.get("/{document_id}/signatures", response_model=list[SignatureOut])
def list_signatures(
    document_id: int,
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    signatures = (
        db.query(DocumentSignature)
        .filter(DocumentSignature.document_id == document_id)
        .order_by(DocumentSignature.date)
        .all()
    )
    return [
        SignatureOut(
            id=s.id,
            user_email=s.user.email,
            role_signataire=s.role_signataire,
            nom_signature=s.nom_signature,
            date=s.date,
        )
        for s in signatures
    ]


# =====================================================================
# Assignations
# =====================================================================

@router.post("/{document_id}/assignments", status_code=201)
def add_assignment(
    document_id: int,
    email: str,
    role_document: str,
    db: Session = Depends(get_db),
    _=Depends(require_permission("documentaire", "manage_assignments")),
):
    document = _get_document_or_404(db, document_id)

    check_email_autorise(email)
    user = db.query(User).filter(User.email == email).first()
    if not user:
        raise HTTPException(status_code=404, detail="Utilisateur introuvable")

    if _get_assignment(db, document_id, user.id, role_document):
        raise HTTPException(status_code=400, detail="Déjà assigné avec ce rôle")

    db.add(DocumentAssignment(document_id=document_id, user_id=user.id, role_document=role_document))
    db.commit()

    _notif(db, user.id, "a_verifier", document.intitule, "/documents/mes-documents")

    return {"message": f"{email} assigné comme {role_document}"}


@router.delete("/{document_id}/assignments/{assignment_id}", status_code=204)
def remove_assignment(
    document_id: int,
    assignment_id: int,
    db: Session = Depends(get_db),
    _=Depends(require_permission("documentaire", "manage_assignments")),
):
    assignment = (
        db.query(DocumentAssignment)
        .filter(DocumentAssignment.id == assignment_id, DocumentAssignment.document_id == document_id)
        .first()
    )
    if not assignment:
        raise HTTPException(status_code=404, detail="Assignation introuvable")

    db.delete(assignment)
    db.commit()


# =====================================================================
# Approbation (directions / approbateurs)
# =====================================================================

@router.patch("/{document_id}/submit-validation", response_model=DocumentDetailOut)
def submit_validation(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    _=Depends(require_permission("documentaire", "submit_validation")),
):
    """Qualité soumet le document vérifié pour approbation."""
    document = _get_document_or_404(db, document_id)
    _check_statut(document, "verifie")
    _check_not_blocked(document)

    if not _required_approval_roles(db, document):
        raise HTTPException(
            status_code=400,
            detail=f"Aucun circuit d'approbation configuré pour le type '{document.type_document}' et aucun approbateur désigné",
        )

    _transition(db, document, "en_attente_validation", current_user)

    for uid in _approbateur_user_ids(db, document):
        _notif(db, uid, "validation_requise", document.intitule, f"/documents/{document.id}/validation", email=True)

    db.refresh(document)
    return _detail(db, document, current_user)


@router.post("/{document_id}/validate", response_model=ValidationOut, status_code=201)
def validate_document(
    document_id: int,
    payload: ValidationConfirm,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Approbation signée par une direction / un approbateur désigné."""
    document = _get_document_or_404(db, document_id)

    if not payload.nom_signature.strip():
        raise HTTPException(status_code=400, detail="Le nom de signature est requis")

    if not payload.certification:
        raise HTTPException(status_code=400, detail="Vous devez certifier avant d'approuver")

    if not current_user.password_hash or not verify_password(payload.password, current_user.password_hash):
        raise HTTPException(status_code=401, detail="Mot de passe incorrect — approbation refusée")

    _check_statut(document, "en_attente_validation")
    _check_not_blocked(document)

    matching_roles = _approval_roles_of(db, current_user, document)
    if not matching_roles:
        raise HTTPException(status_code=403, detail="Vous n'êtes pas approbateur de ce document")

    deja = {
        v.role_direction
        for v in db.query(DocumentValidation).filter(DocumentValidation.document_id == document_id).all()
    }
    restants = sorted(matching_roles - deja)
    if not restants:
        raise HTTPException(status_code=400, detail="Vous avez déjà approuvé ce document")
    role_direction = restants[0]

    validation = DocumentValidation(
        document_id=document_id,
        user_id=current_user.id,
        role_direction=role_direction,
        nom_signature=payload.nom_signature.strip(),
    )
    db.add(validation)
    db.commit()
    db.refresh(validation)

    if _check_all_validated(db, document):
        document.verrouille = True
        _transition(db, document, "valide", current_user)
        _notify_qualite(db, "document_valide", document.intitule, "/documents/gestion")
        _email_service_qualite("document_valide", document.intitule)

    return ValidationOut(
        id=validation.id,
        user_email=current_user.email,
        role_direction=validation.role_direction,
        nom_signature=validation.nom_signature,
        date=validation.date,
    )


@router.get("/{document_id}/validations", response_model=list[ValidationOut])
def list_validations(
    document_id: int,
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    validations = (
        db.query(DocumentValidation)
        .filter(DocumentValidation.document_id == document_id)
        .all()
    )
    return [
        ValidationOut(
            id=v.id,
            user_email=v.user.email,
            role_direction=v.role_direction,
            nom_signature=v.nom_signature,
            date=v.date,
        )
        for v in validations
    ]


# =====================================================================
# Diffusion et lecture
# =====================================================================

@router.patch("/{document_id}/publish", response_model=DocumentDetailOut)
def publish_document(
    document_id: int,
    payload: PublishRequest | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    _=Depends(require_permission("documentaire", "publish")),
):
    """Diffusion par Qualité, vers le service propriétaire + les services
    destinataires choisis."""
    document = _get_document_or_404(db, document_id)
    _check_statut(document, "valide")
    _check_not_blocked(document)

    service_ids = set(payload.service_ids) if payload else set()
    service_ids.discard(document.service_id)
    if service_ids:
        found = {s.id for s in db.query(Service).filter(Service.id.in_(service_ids)).all()}
        if found != service_ids:
            raise HTTPException(status_code=404, detail="Service destinataire introuvable")
    document.services_diffusion = sorted(service_ids)
    document.date_diffusion = datetime.utcnow()

    if document.document_parent_id:
        parent = db.query(Document).filter(Document.id == document.document_parent_id).first()
        if parent:
            parent.statut = "obsolete"

    _transition(db, document, "diffuse", current_user)

    for uid in _users_of_services(db, _diffusion_service_ids(document)):
        _notif(db, uid, "document_diffuse", document.intitule, f"/documents/{document.id}/lire")

    db.refresh(document)
    return _detail(db, document, current_user)


@router.post("/{document_id}/mark-read", status_code=201)
def mark_document_read(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _get_document_or_404(db, document_id)

    existing = (
        db.query(DocumentRead)
        .filter(DocumentRead.document_id == document_id, DocumentRead.user_id == current_user.id)
        .first()
    )
    if existing:
        return {"message": "Déjà marqué comme lu", "date": existing.date}

    db.add(DocumentRead(document_id=document_id, user_id=current_user.id))
    db.commit()
    return {"message": "Marqué comme lu"}


@router.get("/{document_id}/read-status", response_model=ReadStatusOut)
def get_read_status(
    document_id: int,
    db: Session = Depends(get_db),
    _=Depends(require_permission("documentaire", "view_stats")),
):
    document = _get_document_or_404(db, document_id)

    destinataires = _users_of_services(db, _diffusion_service_ids(document))
    lecteurs = {
        r.user_id for r in db.query(DocumentRead).filter(DocumentRead.document_id == document_id).all()
    }
    nb_lecteurs = len(lecteurs & destinataires)
    taux = (nb_lecteurs / len(destinataires)) if destinataires else 0.0

    return ReadStatusOut(
        nb_lecteurs=nb_lecteurs,
        nb_total_service=len(destinataires),
        taux_lecture=round(taux, 2),
    )
