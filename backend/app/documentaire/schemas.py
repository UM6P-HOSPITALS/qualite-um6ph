from datetime import datetime

from pydantic import BaseModel, EmailStr


# ---------- Demandes ----------

NATURES_DEMANDE = ["creation", "modification", "retrait"]

TYPES_DOCUMENT = [
    "politique",
    "processus",
    "tableau_de_bord",
    "procedure",
    "enregistrement",
    "instruction",
    "mode_operatoire",
    "protocole",
    "note_de_service",
    "fiche",
    "plan",
]


class DocumentRequestCreate(BaseModel):
    intitule: str
    nature: str
    type_document: str
    justification: str
    service_id: int
    # Optionnel : par défaut, le responsable rattaché au service est utilisé.
    responsable_email: EmailStr | None = None
    demandeur_est_redacteur: bool = False
    # « Vous êtes : Vérificateur » : le demandeur est proposé comme vérificateur
    demandeur_est_verificateur: bool = False
    redacteurs_supplementaires: list[EmailStr] = []
    verificateur_emails: list[EmailStr] = []
    pieces_jointes: list[str] | None = None
    document_parent_id: int | None = None


class DocumentRequestOut(BaseModel):
    id: int
    document_id: int
    nature: str
    justification: str
    statut: str
    date: datetime

    class Config:
        from_attributes = True


class DocumentRequestPendingOut(BaseModel):
    id: int
    document_id: int
    intitule: str
    nature: str
    type_document: str
    justification: str
    demandeur_email: str
    date: datetime
    # "qualite" : en attente du service Qualité ; "responsable" : en attente du responsable
    etape: str
    service_nom: str
    responsable_email: str
    demandeur_est_redacteur: bool
    demandeur_est_verificateur: bool = False
    redacteurs_proposes: list[str]
    verificateurs_proposes: list[str]
    # Nom affiché (« Prénom Nom ») pour chaque email proposé et le demandeur
    noms: dict[str, str] = {}

    class Config:
        from_attributes = True


class DocumentAcceptRequest(BaseModel):
    redacteur_emails: list[str]
    verificateur_emails: list[str]
    approbateur_emails: list[str] = []


class DocumentRejectRequest(BaseModel):
    motif: str


class ServiceOut(BaseModel):
    id: int
    nom: str
    site_id: int
    responsable_email: str | None = None

    class Config:
        from_attributes = True


# ---------- Templates ----------

class DocumentTemplateCreate(BaseModel):
    type_document: str
    nom: str
    contenu_structure: str


class DocumentTemplateOut(BaseModel):
    id: int
    type_document: str
    nom: str
    contenu_structure: str
    date_creation: datetime

    class Config:
        from_attributes = True


class DocumentTemplateUpdate(BaseModel):
    nom: str | None = None
    contenu_structure: str | None = None


# ---------- Rédaction / détail ----------

class DocumentAssocie(BaseModel):
    type_document: str
    intitule: str
    contenu: str = ""


class DraftSave(BaseModel):
    contenu: str
    documents_associes: list[DocumentAssocie] | None = None


class DocumentDetailOut(BaseModel):
    id: int
    intitule: str
    type_document: str
    statut: str
    contenu: str | None
    perimetre: str | None = None
    confidentialite: str | None = None
    site_nom: str | None = None
    service_nom: str | None = None
    verrouille: bool = False
    bloque: bool = False
    motif_blocage: str | None = None
    version: int = 1
    date_diffusion: datetime | None = None
    documents_associes: list[DocumentAssocie] = []
    services_diffusion: list[int] = []
    # Contexte de l'utilisateur connecté, pour piloter les boutons côté front
    mon_email: str = ""
    mes_roles: list[str] = []
    # Rôles (redacteur / verificateur) pour lesquels l'utilisateur a déjà signé
    mes_signatures: list[str] = []
    redacteurs_ont_signe: bool = False
    # Il reste au moins un rôle d'approbation que l'utilisateur peut exercer
    approbation_attendue: bool = False
    is_qualite: bool = False
    is_approbateur: bool = False
    redacteurs: list[str] = []
    verificateurs: list[str] = []
    verificateurs_ok: list[str] = []

    class Config:
        from_attributes = True


# ---------- Fiche (en-tête + tableaux des modèles Word) ----------

class FicheHistoriqueOut(BaseModel):
    date: datetime | None = None
    motif: str
    version: str


class FicheIntervenantOut(BaseModel):
    nom: str
    fonction: str = ""
    date: datetime | None = None
    signe: bool = False


class FicheValidationOut(BaseModel):
    redacteur: list[FicheIntervenantOut] = []
    verificateur: list[FicheIntervenantOut] = []
    approbateur: list[FicheIntervenantOut] = []


class FicheAssocieOut(BaseModel):
    type_document: str
    intitule: str
    titre: str
    code: str


class FicheOut(BaseModel):
    """Données communes à l'affichage web et à l'export Word : en-tête
    (code, version, DMJ) et tableaux remplis automatiquement."""

    titre: str
    code: str
    version: str
    dmj: datetime | None = None
    historique: list[FicheHistoriqueOut] = []
    validation: FicheValidationOut = FicheValidationOut()
    associes: list[FicheAssocieOut] = []


# ---------- Commentaires ----------

class CommentCreate(BaseModel):
    contenu: str


class QualiteReview(BaseModel):
    # "renvoyer" au rédacteur ou "transmettre" aux vérificateurs
    action: str
    commentaire: str | None = None


class BlockRequest(BaseModel):
    motif: str


class RemarqueRequest(BaseModel):
    commentaire: str


class PublishRequest(BaseModel):
    service_ids: list[int] = []


class CommentOut(BaseModel):
    id: int
    user_email: str
    contenu: str
    date: datetime

    class Config:
        from_attributes = True


# ---------- Signatures ----------

class SignatureConfirm(BaseModel):
    nom_signature: str
    password: str
    certification: bool


class SignatureOut(BaseModel):
    id: int
    user_email: str
    role_signataire: str
    nom_signature: str
    date: datetime

    class Config:
        from_attributes = True


# ---------- Validation par les directions ----------

class ValidationCircuitCreate(BaseModel):
    type_document: str
    role_direction: str


class ValidationCircuitOut(BaseModel):
    id: int
    type_document: str
    role_direction: str

    class Config:
        from_attributes = True


class ValidationConfirm(BaseModel):
    nom_signature: str
    password: str
    certification: bool


class ValidationOut(BaseModel):
    id: int
    user_email: str
    role_direction: str
    nom_signature: str
    date: datetime

    class Config:
        from_attributes = True


# ---------- Diffusion, lecture, recherche ----------

class DocumentApplicableOut(BaseModel):
    id: int
    intitule: str
    type_document: str
    service_nom: str
    date_diffusion: datetime | None
    deja_lu: bool

    class Config:
        from_attributes = True


class ReadStatusOut(BaseModel):
    nb_lecteurs: int
    nb_total_service: int
    taux_lecture: float


class DocumentSearchResultOut(BaseModel):
    id: int
    intitule: str
    type_document: str
    service_nom: str
    statut: str
    auteur_email: str | None

    class Config:
        from_attributes = True


# ---------- Documents à traiter par compte ----------

class DocumentToDoOut(BaseModel):
    id: int
    intitule: str
    type_document: str
    service_nom: str
    statut: str
    action_requise: str
    lien: str


# ---------- Dashboard ----------

class DocumentARevisierOut(BaseModel):
    id: int
    intitule: str
    service_nom: str
    date_diffusion: datetime | None
    date_echeance: datetime


class DashboardOut(BaseModel):
    procedures_en_redaction: int
    docs_en_verification: int
    docs_en_validation: int
    procedures_diffusees: int
    demandes_en_attente: int
    taux_lecture_moyen: float
    procedures_a_reviser: list[DocumentARevisierOut]