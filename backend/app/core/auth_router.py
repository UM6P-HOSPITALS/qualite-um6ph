import json
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import RedirectResponse
from jose import JWTError, jwt
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.domaine import check_email_autorise, email_autorise, message_domaine
from app.core.models import User
from app.core.schemas import Token, UserLogin, UserOut, UserRegister
from app.core.security import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)

router = APIRouter()


# =====================================================================
# SSO Microsoft Entra ID (OpenID Connect, flux « authorization code »)
# =====================================================================

def _sso_configured() -> bool:
    return bool(settings.azure_tenant_id and settings.azure_client_id and settings.azure_client_secret)


def _authority() -> str:
    return f"https://login.microsoftonline.com/{settings.azure_tenant_id}/oauth2/v2.0"


def _front_redirect(params: dict) -> RedirectResponse:
    query = urllib.parse.urlencode(params)
    return RedirectResponse(f"{settings.frontend_url}/login?{query}")


@router.get("/microsoft/enabled")
def microsoft_enabled():
    """Indique au front si le SSO est configuré (bouton actif ou non)."""
    return {"enabled": _sso_configured()}


@router.get("/microsoft/login")
def microsoft_login():
    """Redirige le navigateur vers la page de connexion Microsoft."""
    if not _sso_configured():
        return _front_redirect({"sso_error": "La connexion Microsoft n'est pas encore configurée."})

    # Le state est un JWT signé de courte durée : protège contre le CSRF sans
    # avoir à stocker de session côté serveur.
    state = jwt.encode(
        {"purpose": "sso_state", "exp": datetime.now(timezone.utc) + timedelta(minutes=10)},
        settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )
    params = {
        "client_id": settings.azure_client_id,
        "response_type": "code",
        "redirect_uri": settings.azure_redirect_uri,
        "response_mode": "query",
        "scope": "openid profile email",
        "state": state,
        "prompt": "select_account",
    }
    return RedirectResponse(f"{_authority()}/authorize?{urllib.parse.urlencode(params)}")


@router.get("/microsoft/callback")
def microsoft_callback(
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
    error_description: str | None = None,
    db: Session = Depends(get_db),
):
    """Retour de Microsoft : échange le code contre un id_token, retrouve
    l'utilisateur par email et lui délivre le JWT de la plateforme."""
    if error:
        return _front_redirect({"sso_error": error_description or error})
    if not code or not state:
        return _front_redirect({"sso_error": "Réponse Microsoft incomplète."})

    try:
        claims = jwt.decode(state, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
        if claims.get("purpose") != "sso_state":
            raise JWTError("bad purpose")
    except JWTError:
        return _front_redirect({"sso_error": "Session de connexion expirée, réessayez."})

    body = urllib.parse.urlencode(
        {
            "client_id": settings.azure_client_id,
            "client_secret": settings.azure_client_secret,
            "grant_type": "authorization_code",
            "code": code,
            "redirect_uri": settings.azure_redirect_uri,
            "scope": "openid profile email",
        }
    ).encode("utf-8")
    req = urllib.request.Request(
        f"{_authority()}/token",
        data=body,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            token_data = json.loads(resp.read().decode("utf-8"))
    except (urllib.error.URLError, ValueError) as exc:
        print(f"[SSO] échec de l'échange du code : {exc}")
        return _front_redirect({"sso_error": "Impossible de joindre Microsoft, réessayez."})

    id_token = token_data.get("id_token")
    if not id_token:
        return _front_redirect({"sso_error": "Jeton Microsoft manquant."})

    # Le jeton vient directement du point de terminaison token de Microsoft
    # (canal TLS, client authentifié) : on peut lire ses claims sans revérifier
    # la signature (cf. OpenID Connect Core §3.1.3.7).
    id_claims = jwt.get_unverified_claims(id_token)
    if id_claims.get("aud") != settings.azure_client_id:
        return _front_redirect({"sso_error": "Jeton Microsoft invalide."})

    email = (
        id_claims.get("email")
        or id_claims.get("preferred_username")
        or id_claims.get("upn")
        or ""
    ).strip().lower()
    if not email:
        return _front_redirect({"sso_error": "Aucun email associé au compte Microsoft."})
    if not email_autorise(email):
        return _front_redirect({"sso_error": f"{email} : {message_domaine()}"})

    user = db.query(User).filter(func.lower(User.email) == email).first()
    if not user:
        return _front_redirect(
            {"sso_error": f"Le compte {email} n'est pas autorisé sur la plateforme."}
        )
    if not user.actif:
        return _front_redirect({"sso_error": "Compte désactivé."})

    token = create_access_token(user.id)
    # Le token passe dans le fragment (#) : il n'est jamais envoyé à un serveur
    # ni journalisé dans les logs d'accès.
    return RedirectResponse(f"{settings.frontend_url}/login/callback#token={token}")


@router.post("/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def register(payload: UserRegister, db: Session = Depends(get_db)):
    check_email_autorise(payload.email)
    existing = db.query(User).filter(User.email == payload.email).first()
    if existing:
        raise HTTPException(status_code=400, detail="Cet email est déjà utilisé")

    user = User(
        email=payload.email,
        nom=payload.nom,
        prenom=payload.prenom,
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.post("/login", response_model=Token)
def login(payload: UserLogin, db: Session = Depends(get_db)):
    check_email_autorise(payload.email, status_code=403)
    user =db.query(User).filter(User.email == payload.email).first()

    if not user or not user.password_hash or not verify_password(
        payload.password, user.password_hash
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email ou mot de passe incorrect",
        )

    if not user.actif:
        raise HTTPException(status_code=403, detail="Compte désactivé")

    token = create_access_token(user.id)
    return Token(access_token=token)


@router.get("/me")
def me(current_user: User = Depends(get_current_user)):
    return {
        "id": current_user.id,
        "email": current_user.email,
        "nom": current_user.nom,
        "prenom": current_user.prenom,
        "actif": current_user.actif,
        "roles": [
            {
                "role": ur.role.nom,
                "service": ur.service.nom if ur.service else None,
            }
            for ur in current_user.roles
        ],
    }
