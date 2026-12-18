"""add datalog public visibility

Revision ID: 1ba4a57512e0
Revises: 443dac179894
Create Date: 2026-12-17 23:30:07.654959

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "1ba4a57512e0"
down_revision: Union[str, Sequence[str], None] = "443dac179894"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column(
        "datalogs",
        sa.Column(
            "is_public",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column("datalogs", "is_public")
