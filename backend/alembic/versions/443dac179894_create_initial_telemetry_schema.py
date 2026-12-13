"""create initial telemetry schema

Revision ID: 443dac179894
Revises:
Create Date: 2026-12-13 15:55:46.338494

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# Revision identifiers, used by Alembic.
revision: str = "443dac179894"
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""

    op.create_table(
        "datalogs",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("filename", sa.String(length=255), nullable=False),
        sa.Column("accessport_model", sa.String(length=100), nullable=True),
        sa.Column("firmware_version", sa.String(length=100), nullable=True),
        sa.Column("vehicle", sa.String(length=255), nullable=True),
        sa.Column("reflash_tune", sa.String(length=255), nullable=True),
        sa.Column("realtime_tune", sa.String(length=255), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )

    op.create_table(
        "telemetry_samples",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("datalog_id", sa.Integer(), nullable=False),
        sa.Column("timestamp", sa.Float(), nullable=False),
        sa.Column("rpm", sa.Float(), nullable=True),
        sa.Column("speed", sa.Float(), nullable=True),
        sa.Column("coolant_temp", sa.Float(), nullable=True),
        sa.Column("boost", sa.Float(), nullable=True),
        sa.Column("boost_ext", sa.Float(), nullable=True),
        sa.Column("afr", sa.Float(), nullable=True),
        sa.Column("intake_temp", sa.Float(), nullable=True),
        sa.Column("intake_temp_manifold", sa.Float(), nullable=True),
        sa.Column("throttle_position", sa.Float(), nullable=True),
        sa.Column("fuel_pressure", sa.Float(), nullable=True),
        sa.Column("fuel_pressure_target", sa.Float(), nullable=True),
        sa.Column("map", sa.Float(), nullable=True),
        sa.Column("ignition_timing", sa.Float(), nullable=True),
        sa.Column("inj_duty_cycle", sa.Float(), nullable=True),
        sa.Column("inj_pulse_width", sa.Float(), nullable=True),
        sa.Column("maf_corrected", sa.Float(), nullable=True),
        sa.Column("load", sa.Float(), nullable=True),
        sa.Column("oil_temp", sa.Float(), nullable=True),
        sa.ForeignKeyConstraint(["datalog_id"], ["datalogs.id"]),
        sa.PrimaryKeyConstraint("id"),
    )

    with op.batch_alter_table("telemetry_samples", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_telemetry_samples_datalog_id"),
            ["datalog_id"],
            unique=False,
        )


def downgrade() -> None:
    """Downgrade schema."""

    with op.batch_alter_table("telemetry_samples", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_telemetry_samples_datalog_id"))

    op.drop_table("telemetry_samples")
    op.drop_table("datalogs")
