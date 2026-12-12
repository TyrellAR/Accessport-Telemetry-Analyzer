import pandas as pd
import pytest

from backend.app.services.ingestion.validator import (
    ValidationError,
    validate_telemetry,
)


def test_validate_valid_telemetry():
    df = pd.DataFrame(
        {
            "Time (sec)": [0.1 * i for i in range(10)],
            "RPM (RPM)": [1000 + (100 * i) for i in range(10)],
            "Vehicle Speed (mph)": [i for i in range(10)],
            "Coolant Temp (F)": [180 + i for i in range(10)],
        }
    )

    result = validate_telemetry(df)

    assert result is True


def test_validate_empty_dataframe():
    df = pd.DataFrame()

    with pytest.raises(ValidationError, match="Telemetry data is empty"):
        validate_telemetry(df)


def test_validate_too_few_rows():
    df = pd.DataFrame(
        {
            "Time (sec)": [0.0, 0.1],
            "RPM (RPM)": [1000, 1500],
            "Vehicle Speed (mph)": [0, 5],
            "Coolant Temp (F)": [180, 181],
        }
    )

    with pytest.raises(
        ValidationError,
        match="Telemetry has only 2 rows, need at least 10",
    ):
        validate_telemetry(df)


def test_validate_missing_required_column():
    df = pd.DataFrame(
        {
            "Time (sec)": [0.0] * 10,
            "RPM (RPM)": [1000] * 10,
            "Vehicle Speed (mph)": [0] * 10,
        }
    )

    with pytest.raises(ValidationError, match="Missing required columns"):
        validate_telemetry(df)


def test_validate_required_columns_case_insensitive():
    df = pd.DataFrame(
        {
            "TIME (SEC)": [0.0] * 10,
            "RPM (RPM)": [1000] * 10,
            "VEHICLE SPEED (MPH)": [0] * 10,
            "COOLANT TEMP (F)": [180] * 10,
        }
    )

    result = validate_telemetry(df)

    assert result is True


def test_validate_completely_empty_rows():
    df = pd.DataFrame(
        {
            "Time (sec)": [0.0, 0.1] + [None] * 8,
            "RPM (RPM)": [1000, 1500] + [None] * 8,
            "Vehicle Speed (mph)": [0, 5] + [None] * 8,
            "Coolant Temp (F)": [180, 181] + [None] * 8,
        }
    )

    with pytest.raises(
        ValidationError,
        match="completely empty rows",
    ):
        validate_telemetry(df)


def test_validate_excessive_missing_values():
    df = pd.DataFrame(
        {
            "Time (sec)": [None] * 6 + [0.6, 0.7, 0.8, 0.9],
            "RPM (RPM)": [1000] * 10,
            "Vehicle Speed (mph)": [0] * 10,
            "Coolant Temp (F)": [180] * 10,
        }
    )

    with pytest.raises(
        ValidationError,
        match="Time \\(sec\\).*60.0% missing values",
    ):
        validate_telemetry(df)


def test_validate_numeric_columns():
    df = pd.DataFrame(
        {
            "Time (sec)": [0.1 * i for i in range(10)],
            "RPM (RPM)": [1000 + (100 * i) for i in range(10)],
            "Vehicle Speed (mph)": [i for i in range(10)],
            "Coolant Temp (F)": [180 + i for i in range(10)],
        }
    )

    result = validate_telemetry(df)
    assert result is True


def test_validate_invalid_numeric_value():
    df = pd.DataFrame(
        {
            "Time (sec)": [0.1] * 10,
            "RPM (RPM)": ["1000"] * 10,
            "Vehicle Speed (mph)": [0] * 10,
            "Coolant Temp (F)": [180] * 10,
        }
    )

    df.loc[5, "RPM (RPM)"] = "invalid"

    with pytest.raises(
        ValidationError,
        match="Column 'RPM \\(RPM\\)' contains invalid numeric values",
    ):
        validate_telemetry(df)


def create_valid_telemetry(row_count=10):
    return pd.DataFrame(
        {
            "Time (sec)": [i / 10 for i in range(row_count)],
            "RPM (RPM)": [1000.0] * row_count,
            "Vehicle Speed (mph)": [25.0] * row_count,
            "Coolant Temp (F)": [190.0] * row_count,
            "Boost (psi)": [5.0] * row_count,
            "Oil Temp (F)": [210.0] * row_count,
        }
    )


def test_validate_missing_timestamp():
    df = create_valid_telemetry()

    df.loc[5, "Time (sec)"] = None

    with pytest.raises(
        ValidationError,
        match="timestamps cannot contain missing values",
    ):
        validate_telemetry(df)


@pytest.mark.parametrize("value", [float("inf"), float("-inf")])
@pytest.mark.parametrize(
    "column",
    ["Time (sec)", "Boost (psi)", "Oil Temp (F)"],
)
def test_validate_non_finite_values(column, value):
    df = create_valid_telemetry()

    df.loc[5, column] = value

    with pytest.raises(
        ValidationError,
        match="non-finite numeric values",
    ):
        validate_telemetry(df)


def test_validate_missing_optional_value():
    df = create_valid_telemetry()

    df.loc[5, "Boost (psi)"] = None

    assert validate_telemetry(df) is True


def test_validate_additional_sensor_numeric_value():
    df = create_valid_telemetry()

    df["Oil Temp (F)"] = ["invalid"] * 10

    with pytest.raises(
        ValidationError,
        match="invalid numeric values",
    ):
        validate_telemetry(df)


def test_validate_duplicate_column_names():
    df = create_valid_telemetry()

    df["rpm (rpm)"] = df["RPM (RPM)"]

    with pytest.raises(
        ValidationError,
        match="duplicate column names",
    ):
        validate_telemetry(df)


def test_validate_maximum_rows():
    df = create_valid_telemetry(20_000)

    assert validate_telemetry(df) is True


def test_validate_excessive_rows():
    df = create_valid_telemetry(20_001)

    with pytest.raises(
        ValidationError,
        match="maximum of 20000 rows",
    ):
        validate_telemetry(df)
