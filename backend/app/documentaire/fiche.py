"""Fiche d'un document : en-tête (code, version, DMJ) et tableaux des
modèles Word UM6P Hospitals (historique des modifications, validation,
documents associés), calculés à partir des données de l'application.

Utilisée à la fois par l'affichage web et par l'export Word, pour que les
deux montrent exactement les mêmes informations."""

from sqlalchemy.orm import Session

from app.core.models import User, UserRole
from app.documentaire.models import (
    Document,
    DocumentAssignment,
    DocumentRequest,
    DocumentSignature,
    DocumentValidation,
)
from app.documentaire.schemas import (
    FicheAssocieOut,
    FicheHistoriqueOut,
    FicheIntervenantOut,
    FicheOut,
    FicheValidationOut,
)

TYPE_LABELS = {
    "politique": "Politique",
    "processus": "Processus",
    "tableau_de_bord": "Tableau de bord",
    "procedure": "Procédure",
    "enregistrement": "Enregistrement",
    "instruction": "Instruction",
    "mode_operatoire": "Mode opératoire",
    "protocole": "Protocole",
    "note_de_service": "Note de service",
    "fiche": "Fiche",
    "plan": "Plan",
}

# Préfixe « Y » du code X-Yn (le « X » est conservé tel quel, comme dans les modèles)
TYPE_PREFIXES = {
    "procedure": "PRO",
    "protocole": "PROT",
    "mode_operatoire": "MO",
    "instruction": "INS",
    "enregistrement": "ENR",
    "fiche": "FI",
    "plan": "PL",
    "note_de_service": "NS",
    "politique": "POL",
    "processus": "PRC",
    "tableau_de_bord": "TB",
}

ROLE_LABELS = {
    "responsable_service": "Responsable de service",
    "qualite": "Service Qualité",
    "direction_generale": "Direction générale",
    "direction_medicale": "Direction médicale",
    "direction_financiere": "Direction financière",
    "direction_rh": "Direction RH",
    "approbateur": "Approbateur",
}


def titre_document(type_document: str, intitule: str) -> str:
    """« Procédure ……» -> « Procédure <intitulé> », sans doubler le type si
    l'intitulé le contient déjà (« Procédure de stérilisation »)."""
    label = TYPE_LABELS.get(type_document, "")
    if not label or intitule.lower().startswith(label.lower()):
        return intitule
    return f"{label} {intitule}"


def code_document(type_document: str, numero: int, rang_associe: int | None = None) -> str:
    code = f"X-{TYPE_PREFIXES.get(type_document, 'DOC')}{numero}"
    return f"{code}-{rang_associe}" if rang_associe else code


def chaine_versions(db: Session, document: Document) -> list[Document]:
    """Versions successives du document, de la création à la version courante."""
    chaine = [document]
    vus = {document.id}
    while chaine[0].document_parent_id and chaine[0].document_parent_id not in vus:
        parent = db.query(Document).filter(Document.id == chaine[0].document_parent_id).first()
        if not parent:
            break
        chaine.insert(0, parent)
        vus.add(parent.id)
    return chaine


def _nom_complet(user: User) -> str:
    nom = f"{user.prenom or ''} {user.nom or ''}".strip()
    return nom or user.email


def _fonction(db: Session, user: User) -> str:
    libelles: list[str] = []
    for ur in db.query(UserRole).filter(UserRole.user_id == user.id).all():
        label = ROLE_LABELS.get(ur.role.nom) if ur.role else None
        if not label:
            continue
        if ur.service and ur.role.nom == "responsable_service":
            label = f"{label} — {ur.service.nom}"
        if label not in libelles:
            libelles.append(label)
    return ", ".join(libelles)


def _intervenants_signataires(db: Session, document: Document, role: str) -> list[FicheIntervenantOut]:
    """Rédacteurs / vérificateurs : les personnes désignées, avec la date de
    signature une fois signé."""
    signatures = {
        s.user_id: s
        for s in db.query(DocumentSignature)
        .filter(DocumentSignature.document_id == document.id, DocumentSignature.role_signataire == role)
        .all()
    }
    users: list[User] = [
        a.user
        for a in db.query(DocumentAssignment)
        .filter(DocumentAssignment.document_id == document.id, DocumentAssignment.role_document == role)
        .order_by(DocumentAssignment.id)
        .all()
    ]
    ids = {u.id for u in users}
    users += [s.user for uid, s in signatures.items() if uid not in ids]

    result = []
    for user in users:
        sig = signatures.get(user.id)
        result.append(
            FicheIntervenantOut(
                nom=sig.nom_signature if sig else _nom_complet(user),
                fonction=_fonction(db, user),
                date=sig.date if sig else None,
                signe=sig is not None,
            )
        )
    return result


def _approbateurs(db: Session, document: Document) -> list[FicheIntervenantOut]:
    validations = (
        db.query(DocumentValidation)
        .filter(DocumentValidation.document_id == document.id)
        .order_by(DocumentValidation.date)
        .all()
    )
    result = [
        FicheIntervenantOut(
            nom=v.nom_signature,
            fonction=ROLE_LABELS.get(v.role_direction, "")
            if v.role_direction != "approbateur"
            else _fonction(db, v.user) or "Approbateur",
            date=v.date,
            signe=True,
        )
        for v in validations
    ]
    # Approbateurs désignés nominativement qui n'ont pas encore approuvé
    deja = {v.user_id for v in validations}
    for a in (
        db.query(DocumentAssignment)
        .filter(DocumentAssignment.document_id == document.id, DocumentAssignment.role_document == "approbateur")
        .order_by(DocumentAssignment.id)
        .all()
    ):
        if a.user_id not in deja:
            result.append(FicheIntervenantOut(nom=_nom_complet(a.user), fonction=_fonction(db, a.user)))
    return result


def construire_fiche(db: Session, document: Document) -> FicheOut:
    chaine = chaine_versions(db, document)
    # Le code reste celui du document d'origine ; seule la version change.
    numero = chaine[0].id

    historique = []
    for rang, version in enumerate(chaine):
        demande = db.query(DocumentRequest).filter(DocumentRequest.document_id == version.id).first()
        if rang == 0 and (demande is None or demande.nature == "creation"):
            motif = "Création"
        else:
            motif = (demande.justification if demande else "") or "Révision"
        historique.append(
            FicheHistoriqueOut(date=version.date_diffusion, motif=motif, version=f"{rang:02d}")
        )

    associes = [
        FicheAssocieOut(
            type_document=a.get("type_document", ""),
            intitule=a.get("intitule", ""),
            titre=titre_document(a.get("type_document", ""), a.get("intitule", "")),
            code=code_document(a.get("type_document", ""), numero, rang),
        )
        for rang, a in enumerate(document.documents_associes or [], start=1)
    ]

    return FicheOut(
        titre=titre_document(document.type_document, document.intitule),
        code=code_document(document.type_document, numero),
        version=f"{len(chaine) - 1:02d}",
        dmj=document.date_diffusion,
        historique=historique,
        validation=FicheValidationOut(
            redacteur=_intervenants_signataires(db, document, "redacteur"),
            verificateur=_intervenants_signataires(db, document, "verificateur"),
            approbateur=_approbateurs(db, document),
        ),
        associes=associes,
    )
