from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Base de données
    database_url: str = "postgresql://qualite-um6ph:qualite-um6ph@localhost:5432/qualite-um6ph"

    # Redis
    redis_url: str = "redis://localhost:6379/0"

    # Authentification classique (JWT maison, en attendant Microsoft Entra ID)
    jwt_secret_key: str = "change-moi-en-production"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 480  # 8h

    # Microsoft Entra ID (SSO « Se connecter avec Microsoft »)
    azure_tenant_id: str = ""
    azure_client_id: str = ""
    azure_client_secret: str = ""
    # URL de callback déclarée dans l'App Registration Azure (Redirect URI, type Web)
    azure_redirect_uri: str = "http://localhost:8000/auth/microsoft/callback"

    # URL du front, utilisée pour rediriger après le SSO
    frontend_url: str = "http://localhost:3000"

    # Seul domaine email accepté sur la plateforme (connexion, création de
    # compte, désignation d'intervenants).
    domaine_email_autorise: str = "um6p-hospitals.ma"

    # Boîte mail du service Qualité, notifiée à chaque nouvelle demande / approbation.
    # Phase de test : compte de test Qualité (seed_comptes_test). À remplacer par
    # la vraie boîte du service (variable QUALITE_SERVICE_EMAIL) en production.
    qualite_service_email: str = "qualite@um6p-hospitals.ma"

    # SMTP (à remplir au ticket FEATURE-SETUP-05)
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""

    # CORS
    cors_origins: list[str] = ["http://localhost:3000", "http://localhost:3001"]


settings = Settings()
