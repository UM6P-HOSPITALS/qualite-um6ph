"""Comptes de test @um6p-hospitals.ma — un par rôle, pour dérouler tout le
circuit documentaire. Idempotent : relançable sans créer de doublons (le mot
de passe est réinitialisé à chaque exécution).

Usage : python -m app.core.seed_comptes_test

⚠ Réservé au développement / à la recette : ne pas lancer en production.
"""

from app.core.database import SessionLocal
from app.core.models import Role, Service, User, UserRole
from app.core.security import hash_password
from app.documentaire.models import ValidationCircuit

MOT_DE_PASSE = "Test@2026"
DOMAINE = "um6p-hospitals.ma"

# (email local, prénom, nom, rôle, service ou None)
COMPTES = [
    ("qualite", "Service", "Qualité", "qualite", None),
    ("responsable.chirurgie", "Responsable", "Chirurgie", "responsable_service", "Chirurgie"),
    ("responsable.cardiologie", "Responsable", "Cardiologie", "responsable_service", "Cardiologie"),
    # Le service Qualité n'a qu'une adresse : le compte qualite@ est aussi le
    # responsable du « Service Qualité » (connexion SSO à terme).
    ("qualite", "Service", "Qualité", "responsable_service", "Service Qualité"),
    ("redacteur", "Rédacteur", "Chirurgie", "redacteur", "Chirurgie"),
    ("redacteur2", "Rédacteur 2", "Chirurgie", "redacteur", "Chirurgie"),
    ("verificateur", "Vérificateur", "Chirurgie", "verificateur", "Chirurgie"),
    ("approbateur", "Approbateur", "Chirurgie", "approbateur", "Chirurgie"),
    ("direction.generale", "Direction", "Générale", "direction_generale", None),
    ("direction.medicale", "Direction", "Médicale", "direction_medicale", None),
    ("direction.financiere", "Direction", "Financière", "direction_financiere", None),
    ("direction.rh", "Direction", "RH", "direction_rh", None),
    # Simple lecteur d'un autre service, pour tester la diffusion multi-services
    ("utilisateur.cardiologie", "Utilisateur", "Cardiologie", "redacteur", "Cardiologie"),
]

TYPES_DOCUMENT = [
    "politique", "processus", "tableau_de_bord", "procedure", "enregistrement",
    "instruction", "mode_operatoire", "protocole", "note_de_service", "fiche", "plan",
]


def run():
    db = SessionLocal()
    try:
        for local, prenom, nom, role_nom, service_nom in COMPTES:
            email = f"{local}@{DOMAINE}"
            role = db.query(Role).filter_by(nom=role_nom).first()
            if not role:
                print(f"Rôle {role_nom} introuvable — lance d'abord python -m app.core.seed")
                return
            service = db.query(Service).filter_by(nom=service_nom).first() if service_nom else None
            if service_nom and not service:
                print(f"Service {service_nom} introuvable — compte {email} ignoré")
                continue

            user = db.query(User).filter_by(email=email).first()
            if not user:
                user = User(email=email, nom=nom, prenom=prenom)
                db.add(user)
            user.password_hash = hash_password(MOT_DE_PASSE)
            user.actif = True
            db.flush()

            exists = (
                db.query(UserRole)
                .filter_by(user_id=user.id, role_id=role.id, service_id=service.id if service else None)
                .first()
            )
            if not exists:
                db.add(UserRole(user_id=user.id, role_id=role.id, service_id=service.id if service else None))

        # Circuit d'approbation : Direction générale pour tous les types,
        # pour que chaque document de test puisse être approuvé.
        for type_document in TYPES_DOCUMENT:
            if not db.query(ValidationCircuit).filter_by(
                type_document=type_document, role_direction="direction_generale"
            ).first():
                db.add(ValidationCircuit(type_document=type_document, role_direction="direction_generale"))

        db.commit()
        nb_comptes = len({local for local, *_ in COMPTES})
        print(f"{nb_comptes} comptes de test prêts — mot de passe : {MOT_DE_PASSE}")
    finally:
        db.close()


if __name__ == "__main__":
    run()
