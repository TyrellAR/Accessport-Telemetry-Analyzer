"""Provision restricted PostgreSQL application roles."""

import os

import psycopg
from psycopg import sql

MIGRATOR_ROLE = "ata_migrator"
RUNTIME_ROLE = "ata_runtime"

APPLICATION_TABLES = (
    "alembic_version",
    "datalogs",
    "telemetry_samples",
)


def provision_role(cursor, role: str, password: str) -> None:
    """Create or update a restricted PostgreSQL login role."""

    cursor.execute(
        "SELECT 1 FROM pg_roles WHERE rolname = %s",
        (role,),
    )

    if cursor.fetchone() is None:
        cursor.execute(sql.SQL("CREATE ROLE {}").format(sql.Identifier(role)))

    cursor.execute(
        sql.SQL(
            """
            ALTER ROLE {}
            WITH LOGIN
            NOSUPERUSER
            NOCREATEDB
            NOCREATEROLE
            NOREPLICATION
            NOBYPASSRLS
            NOINHERIT
            PASSWORD {}
            """
        ).format(
            sql.Identifier(role),
            sql.Literal(password),
        )
    )


def provision_database() -> None:
    """Configure database ownership and application privileges."""

    database = os.environ["POSTGRES_DB"]
    admin = os.environ["POSTGRES_USER"]

    migrator_password = os.environ["MIGRATOR_PASSWORD"]
    runtime_password = os.environ["RUNTIME_PASSWORD"]
    admin_password = os.environ["POSTGRES_PASSWORD"]

    passwords = (
        admin_password,
        migrator_password,
        runtime_password,
    )

    if any(len(password) < 32 for password in passwords):
        raise ValueError("Database passwords must contain at least 32 characters.")

    if len(set(passwords)) != 3:
        raise ValueError("Database roles must use distinct passwords.")

    if admin in (MIGRATOR_ROLE, RUNTIME_ROLE):
        raise ValueError("Administrator and application roles must be distinct.")

    with psycopg.connect(
        host="db",
        port=5432,
        dbname=database,
        user=admin,
        password=admin_password,
        connect_timeout=5,
    ) as connection:
        with connection.cursor() as cursor:
            provision_role(
                cursor,
                MIGRATOR_ROLE,
                migrator_password,
            )

            provision_role(
                cursor,
                RUNTIME_ROLE,
                runtime_password,
            )

            migrator = sql.Identifier(MIGRATOR_ROLE)
            runtime = sql.Identifier(RUNTIME_ROLE)
            database_identifier = sql.Identifier(database)

            # Remove implicit database access.
            cursor.execute(
                sql.SQL("REVOKE ALL ON DATABASE {} FROM PUBLIC").format(
                    database_identifier
                )
            )

            cursor.execute(
                sql.SQL("GRANT CONNECT ON DATABASE {} TO {}, {}").format(
                    database_identifier,
                    migrator,
                    runtime,
                )
            )

            # Separate schema management from runtime access.
            cursor.execute("REVOKE ALL ON SCHEMA public FROM PUBLIC")

            cursor.execute(
                sql.SQL("GRANT USAGE, CREATE ON SCHEMA public TO {}").format(migrator)
            )

            cursor.execute(
                sql.SQL("REVOKE ALL ON SCHEMA public FROM {}").format(runtime)
            )

            cursor.execute(
                sql.SQL("GRANT USAGE ON SCHEMA public TO {}").format(runtime)
            )

            # Transfer existing application tables.
            # Associated owned sequences follow table ownership.
            for table in APPLICATION_TABLES:
                cursor.execute(
                    "SELECT to_regclass(%s)",
                    (f"public.{table}",),
                )

                if cursor.fetchone()[0] is not None:
                    cursor.execute(
                        sql.SQL("ALTER TABLE {} OWNER TO {}").format(
                            sql.Identifier("public", table),
                            migrator,
                        )
                    )

            # Clear previous direct runtime privileges.
            cursor.execute(
                sql.SQL(
                    """
                    REVOKE ALL ON ALL TABLES
                    IN SCHEMA public FROM {}
                    """
                ).format(runtime)
            )

            cursor.execute(
                sql.SQL(
                    """
                    REVOKE ALL ON ALL SEQUENCES
                    IN SCHEMA public FROM {}
                    """
                ).format(runtime)
            )

            # Grant access to existing telemetry tables.
            for table in ("datalogs", "telemetry_samples"):
                cursor.execute(
                    "SELECT to_regclass(%s)",
                    (f"public.{table}",),
                )

                if cursor.fetchone()[0] is not None:
                    cursor.execute(
                        sql.SQL(
                            """
                            GRANT SELECT, INSERT, DELETE
                            ON TABLE {} TO {}
                            """
                        ).format(
                            sql.Identifier("public", table),
                            runtime,
                        )
                    )

            # Permit primary key generation.
            cursor.execute(
                sql.SQL(
                    """
                    GRANT USAGE ON ALL SEQUENCES
                    IN SCHEMA public TO {}
                    """
                ).format(runtime)
            )

            # Apply privileges to sequences created by future migrations.
            cursor.execute(
                sql.SQL(
                    """
                    ALTER DEFAULT PRIVILEGES
                    FOR ROLE {}
                    IN SCHEMA public
                    GRANT USAGE ON SEQUENCES TO {}
                    """
                ).format(migrator, runtime)
            )

    print("Database role provisioning completed successfully.")


if __name__ == "__main__":
    provision_database()
