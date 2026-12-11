"""Restriction au domaine email de l'établissement (settings.domaine_email_autorise) :
seules les adresses @um6p-hospitals.ma peuvent se connecter, créer un compte
ou être désignées comme intervenant."""

from fastapi import HTTPException

from app.core.config import settings


def email_autorise(email: str | None) -> bool:
    return bool(email) and email.strip().lower().endswith("@" + settings.domaine_email_autorise.lower())


def message_domaine() -> str:
    return f"Seules les adresses @{settings.domaine_email_autorise} sont acceptées sur la plateforme."


def check_email_autorise(email: str | None, status_code: int = 400):
    if not email_autorise(email):
        raise HTTPException(status_code=status_code, detail=f"{email} : {message_domaine()}")


def check_emails_autorises(emails) -> None:
    refuses = [str(e) for e in emails if not email_autorise(str(e))]
    if refuses:
        raise HTTPException(status_code=400, detail=f"{', '.join(refuses)} : {message_domaine()}")
