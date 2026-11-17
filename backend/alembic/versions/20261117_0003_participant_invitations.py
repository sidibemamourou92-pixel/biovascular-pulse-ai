"""Participant invitations (PROFESSIONAL_ACCESS consent links; token stored as SHA-256 hash).

Revision ID: 0003
Revises: 0002
Create Date: 2026-11-17 10:38:27.026584
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = '0003'
down_revision: str | None = '0002'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table('participant_invitations',
    sa.Column('id', sa.Uuid(), nullable=False),
    sa.Column('participant_id', sa.Uuid(), nullable=False),
    sa.Column('created_by_id', sa.Uuid(), nullable=True),
    sa.Column('token_hash', sa.String(length=64), nullable=False),
    sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('accepted_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('revoked_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    sa.ForeignKeyConstraint(['created_by_id'], ['users.id'], name=op.f('fk_participant_invitations_created_by_id_users'), ondelete='SET NULL'),
    sa.ForeignKeyConstraint(['participant_id'], ['participants.id'], name=op.f('fk_participant_invitations_participant_id_participants'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_participant_invitations')),
    sa.UniqueConstraint('token_hash', name=op.f('uq_participant_invitations_token_hash'))
    )
    op.create_index(op.f('ix_participant_invitations_participant_id'), 'participant_invitations', ['participant_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_participant_invitations_participant_id'), table_name='participant_invitations')
    op.drop_table('participant_invitations')
