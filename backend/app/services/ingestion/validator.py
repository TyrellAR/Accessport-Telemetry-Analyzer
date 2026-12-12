"""
Validator for COBB Accessport telemetry data.

Validates data quality and required columns.
"""

import numpy as np
import pandas as pd

from backend.app.services.ingestion.normalizer import (
    COLUMN_NAME_MAPPING,
)


class ValidationError(Exception):
    """Raised when telemetry data validation fails."""

    pass


# Required telemetry columns that must be present in every valid Accessport log
REQUIRED_COLUMNS = {
    "time (sec)",
    "rpm (rpm)",
    "vehicle speed (mph)",
    "coolant temp (f)",
}

# Optional but commonly analyzed columns
OPTIONAL_COLUMNS = {
    "boost (psi)",
    "boost extended (psi)",
    "af sens 1 ratio (afr)",
    "intake temp (f)",
    "throttle pos (%)",
    "fuel pressure (psi)",
    "man abs press (psi)",
    "ignition timing (°)",
}

NUMERIC_COLUMNS = set(COLUMN_NAME_MAPPING)

MIN_TELEMETRY_ROWS = 10
MAX_TELEMETRY_ROWS = 20_000


def validate_telemetry(df: pd.DataFrame) -> bool:
    """Validate telemetry data quality and required columns."""

    if df.empty:
        raise ValidationError("Telemetry data is empty")

    if len(df) < MIN_TELEMETRY_ROWS:
        raise ValidationError(
            f"Telemetry has only {len(df)} rows, need at least {MIN_TELEMETRY_ROWS}"
        )

    if len(df) > MAX_TELEMETRY_ROWS:
        raise ValidationError(
            f"Telemetry exceeds the maximum of {MAX_TELEMETRY_ROWS} rows"
        )

    _validate_required_columns(df)
    _validate_data_integrity(df)
    _validate_numeric_columns(df)

    return True


def _validate_required_columns(df: pd.DataFrame) -> None:
    """Check that all required telemetry columns exist."""

    normalized_columns = [col.lower().strip() for col in df.columns]

    if len(normalized_columns) != len(set(normalized_columns)):
        raise ValidationError("Telemetry contains duplicate column names")

    missing = REQUIRED_COLUMNS - set(normalized_columns)

    if missing:
        raise ValidationError(f"Missing required columns: {', '.join(sorted(missing))}")


def _validate_data_integrity(df: pd.DataFrame) -> None:
    """Validate missing values in critical telemetry columns."""

    empty_rows = df.isna().all(axis=1).sum()

    if empty_rows > 0:
        raise ValidationError(f"Found {empty_rows} completely empty rows")

    df_columns_by_lower = {col.lower().strip(): col for col in df.columns}

    for column in REQUIRED_COLUMNS:
        actual_column = df_columns_by_lower[column]

        nan_count = df[actual_column].isna().sum()
        nan_percentage = (nan_count / len(df)) * 100

        if nan_percentage > 50:
            raise ValidationError(
                f"Column '{actual_column}' has {nan_percentage:.1f}% missing values"
            )

    timestamp_column = df_columns_by_lower["time (sec)"]

    if df[timestamp_column].isna().any():
        raise ValidationError("Telemetry timestamps cannot contain missing values")

    critical_columns = {
        "time (sec)",
        "rpm (rpm)",
        "vehicle speed (mph)",
        "coolant temp (f)",
    }

    df_columns_by_lower = {col.lower(): col for col in df.columns}

    # Check critical columns for excessive NaN values
    # (allow some missing data, but not too much)
    for column in critical_columns:
        actual_column = df_columns_by_lower[column]

        nan_count = df[actual_column].isna().sum()
        nan_percentage = (nan_count / len(df)) * 100

        if nan_percentage > 50:
            raise ValidationError(
                f"Column '{actual_column}' has {nan_percentage:.1f}% missing values"
            )


def _validate_numeric_columns(df: pd.DataFrame) -> None:
    """Reject invalid and infinite numeric telemetry values."""

    df_columns_by_lower = {col.lower().strip(): col for col in df.columns}

    for column in NUMERIC_COLUMNS:
        if column not in df_columns_by_lower:
            continue

        actual_column = df_columns_by_lower[column]

        converted = pd.to_numeric(
            df[actual_column],
            errors="coerce",
        )

        invalid_values = converted.isna() & df[actual_column].notna()

        if invalid_values.any():
            raise ValidationError(
                f"Column '{actual_column}' contains invalid numeric values"
            )

        if np.isinf(converted.dropna()).any():
            raise ValidationError(
                f"Column '{actual_column}' contains non-finite numeric values"
            )
