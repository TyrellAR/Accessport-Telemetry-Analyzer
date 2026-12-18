import pytest
from pydantic import ValidationError

from backend.app.core.config import Settings


@pytest.fixture(autouse=True)
def isolate_environment(monkeypatch):
    """Prevent local environment settings from affecting tests."""

    variables = (
        "APP_NAME",
        "APP_VERSION",
        "APP_ENV",
        "DEBUG",
        "DATABASE_URL",
        "DATABASE_ECHO",
        "DATABASE_POOL_SIZE",
        "DATABASE_MAX_OVERFLOW",
        "ADMIN_API_TOKEN",
        "PUBLIC_DEMO_MODE",
    )

    for variable in variables:
        monkeypatch.delenv(variable, raising=False)
        monkeypatch.delenv(variable.lower(), raising=False)


def test_default_settings():
    settings = Settings(_env_file=None)

    assert settings.app_name == "Accessport Telemetry Analyzer"
    assert settings.app_version == "0.1.0"
    assert settings.app_env == "development"
    assert settings.debug is False
    assert settings.database_echo is False


def test_default_database_url():
    settings = Settings(_env_file=None)

    assert (
        settings.database_url.get_secret_value()
        == "sqlite:///./accessport_telemetry.db"
    )


def test_environment_variable_override(monkeypatch):
    monkeypatch.setenv("APP_ENV", "testing")
    monkeypatch.setenv("DATABASE_URL", "sqlite:///:memory:")

    settings = Settings(_env_file=None)

    assert settings.app_env == "testing"
    assert settings.database_url.get_secret_value() == "sqlite:///:memory:"


def test_environment_file(tmp_path):
    env_file = tmp_path / ".env"

    env_file.write_text(
        "APP_ENV=testing\nDATABASE_URL=sqlite:///:memory:\nDATABASE_POOL_SIZE=8\n"
    )

    settings = Settings(_env_file=env_file)

    assert settings.app_env == "testing"
    assert settings.database_pool_size == 8


def test_environment_variable_overrides_file(
    monkeypatch,
    tmp_path,
):
    env_file = tmp_path / ".env"
    env_file.write_text("DATABASE_POOL_SIZE=8\n")

    monkeypatch.setenv("DATABASE_POOL_SIZE", "12")

    settings = Settings(_env_file=env_file)

    assert settings.database_pool_size == 12


def test_invalid_application_environment():
    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,
            app_env="invalid",
        )


def test_invalid_database_url():
    with pytest.raises(ValidationError, match="Invalid DATABASE_URL"):
        Settings(
            _env_file=None,
            database_url="invalid-url",
        )


def test_unsupported_database_driver():
    with pytest.raises(
        ValidationError,
        match="Unsupported database driver",
    ):
        Settings(
            _env_file=None,
            database_url="mysql://localhost/ata",
        )


def test_production_requires_postgresql():
    with pytest.raises(
        ValidationError,
        match="Production requires PostgreSQL",
    ):
        Settings(
            _env_file=None,
            app_env="production",
            database_url="sqlite:///production.db",
        )


def test_valid_production_configuration():
    settings = Settings(
        _env_file=None,
        app_env="production",
        database_url=("postgresql+psycopg://ata:password@localhost:5432/ata"),
        public_demo_mode=True,
        admin_api_token="a" * 64,
    )

    assert settings.app_env == "production"
    assert settings.debug is False
    assert settings.public_demo_mode is True
    assert settings.admin_api_token is not None


@pytest.mark.parametrize(
    "override",
    [
        {"debug": True},
        {"database_echo": True},
    ],
)
def test_production_rejects_debug_configuration(override):
    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,
            app_env="production",
            database_url=("postgresql+psycopg://ata:password@localhost:5432/ata"),
            **override,
        )


@pytest.mark.parametrize(
    "override",
    [
        {"database_pool_size": 0},
        {"database_pool_size": 51},
        {"database_max_overflow": -1},
        {"database_max_overflow": 51},
    ],
)
def test_invalid_pool_configuration(override):
    with pytest.raises(ValidationError):
        Settings(_env_file=None, **override)


def test_database_credentials_are_masked():
    settings = Settings(
        _env_file=None,
        database_url=("postgresql+psycopg://ata:secret-password@localhost/ata"),
    )

    assert "secret-password" not in repr(settings)
    assert "secret-password" not in str(settings)


@pytest.mark.parametrize(
    ("public_mode", "token", "message"),
    [
        (False, "a" * 64, "Production requires public demo mode"),
        (True, None, "Production requires a strong admin API token"),
        (True, "weak", "Production requires a strong admin API token"),
    ],
)
def test_production_requires_secure_demo_configuration(
    public_mode,
    token,
    message,
):
    with pytest.raises(ValidationError, match=message):
        Settings(
            _env_file=None,
            app_env="production",
            debug=False,
            database_echo=False,
            database_url=("postgresql+psycopg://ata:password@localhost:5432/ata"),
            public_demo_mode=public_mode,
            admin_api_token=token,
        )
