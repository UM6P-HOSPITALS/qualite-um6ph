from fastapi import Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.models import Permission, Role, User, UserRole
from app.core.security import get_current_user


def require_qualite(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> User:
    """Accès réservé au service Qualité (rôle « qualite »). Utilisé pour le
    module Audits & inspections : les responsables et le personnel n'ont
    accès qu'à la gestion documentaire et aux événements indésirables."""
    est_qualite = (
        db.query(UserRole)
        .join(Role, Role.id == UserRole.role_id)
        .filter(UserRole.user_id == current_user.id, Role.nom == "qualite")
        .first()
        is not None
    )
    if not est_qualite:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Module réservé au service Qualité")
    return current_user


def require_permission(module: str, action: str):
    """Fabrique une dépendance FastAPI qui vérifie qu'un des rôles de
    l'utilisateur courant a le droit `action` sur `module`.

    Usage :
        @router.post("/documents/{id}/publish")
        def publish(..., _: User = Depends(require_permission("documentaire", "publish"))):
            ...
    """

    def checker(
        current_user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ) -> User:
        role_ids = [ur.role_id for ur in current_user.roles]
        if not role_ids:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Aucun rôle attribué")

        allowed = (
            db.query(Permission)
            .filter(
                Permission.role_id.in_(role_ids),
                Permission.module == module,
                Permission.action == action,
                Permission.autorise.is_(True),
            )
            .first()
        )
        if not allowed:
            raise HTTPException(
                status.HTTP_403_FORBIDDEN,
                f"Droit manquant : {module}.{action}",
            )
        return current_user

    return checker
