"""documentaire: services_concernes, retention et archivage

Revision ID: b71a4f2e9c3d
Revises: 840cf3a59670
Create Date: 2026-09-15 00:00:00.000000

Fichier reconstitué : la migration avait été appliquée à la base mais son
fichier source avait disparu (seul le .pyc subsistait).
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'b71a4f2e9c3d'
down_revision: Union[str, None] = '840cf3a59670'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('documents', sa.Column('date_obsolescence', sa.DateTime(), nullable=True))
    op.add_column('document_requests', sa.Column('services_concernes', sa.Text(), nullable=True))
    op.add_column('document_templates', sa.Column('duree_conservation_jours', sa.Integer(), nullable=True))


def downgrade() -> None:
    op.drop_column('document_templates', 'duree_conservation_jours')
    op.drop_column('document_requests', 'services_concernes')
    op.drop_column('documents', 'date_obsolescence')
