"""documentaire workflow v2 : revue qualité, blocage, diffusion par service,
documents associés, validation vérificateurs

Revision ID: a7c3e91d2f10
Revises: b71a4f2e9c3d
Create Date: 2026-11-25 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a7c3e91d2f10'
down_revision: Union[str, None] = 'b71a4f2e9c3d'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('documents', sa.Column('bloque', sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column('documents', sa.Column('motif_blocage', sa.Text(), nullable=True))
    op.add_column('documents', sa.Column('services_diffusion', sa.JSON(), nullable=True))
    op.add_column('documents', sa.Column('documents_associes', sa.JSON(), nullable=True))

    op.add_column(
        'document_requests',
        sa.Column('demandeur_est_redacteur', sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.add_column('document_requests', sa.Column('redacteurs_proposes', sa.JSON(), nullable=True))
    op.add_column('document_requests', sa.Column('verificateurs_proposes', sa.JSON(), nullable=True))

    op.create_table(
        'document_verifier_approvals',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('document_id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('date', sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(['document_id'], ['documents.id']),
        sa.ForeignKeyConstraint(['user_id'], ['users.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('document_id', 'user_id', name='uq_doc_verifier_approval'),
    )


def downgrade() -> None:
    op.drop_table('document_verifier_approvals')
    op.drop_column('document_requests', 'verificateurs_proposes')
    op.drop_column('document_requests', 'redacteurs_proposes')
    op.drop_column('document_requests', 'demandeur_est_redacteur')
    op.drop_column('documents', 'documents_associes')
    op.drop_column('documents', 'services_diffusion')
    op.drop_column('documents', 'motif_blocage')
    op.drop_column('documents', 'bloque')
