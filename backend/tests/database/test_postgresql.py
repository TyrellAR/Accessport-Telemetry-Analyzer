import os
from uuid import uuid4

import pytest
from sqlalchemy import func, inspect, select, text
from sqlalchemy.orm import Session

from backend.app.core.config import Settings
from backend.app.database.database import create_database_engine
from backend.app.database.models import (
    Base,
    DatalogModel,
    TelemetrySampleModel,
)


@pytest.fixture(scope="module")
def postgresql_engine():
    database_url = os.getenv("ATA_TEST_POSTGRES_URL")

    if not database_url:
        pytest.skip("PostgreSQL test database not configured")

    settings = Settings(
        _env_file=None,
        app_env="testing",
        database_url=database_url,
        database_echo=False,
    )

    engine = create_database_engine(settings)
    schema = f"ata_test_{uuid4().hex}"

    try:
        assert engine.dialect.name == "postgresql"

        with engine.begin() as connection:
            connection.execute(text(f'CREATE SCHEMA "{schema}"'))

        test_engine = engine.execution_options(schema_translate_map={None: schema})

        Base.metadata.create_all(bind=test_engine)

        yield test_engine, schema

    finally:
        try:
            with engine.begin() as connection:
                connection.execute(text(f'DROP SCHEMA IF EXISTS "{schema}" CASCADE'))
        finally:
            engine.dispose()


@pytest.fixture
def db_session(postgresql_engine):
    engine, _ = postgresql_engine

    with engine.connect() as connection:
        transaction = connection.begin()

        session = Session(
            bind=connection,
            join_transaction_mode="create_savepoint",
        )

        try:
            yield session
        finally:
            session.close()
            transaction.rollback()


def create_datalog(session):
    datalog = DatalogModel(filename="postgresql_test.csv")

    session.add(datalog)
    session.flush()

    return datalog


def test_postgresql_connection(postgresql_engine):
    engine, _ = postgresql_engine

    with engine.connect() as connection:
        result = connection.execute(text("SELECT 1"))

        assert result.scalar_one() == 1


def test_postgresql_schema_creation(postgresql_engine):
    engine, schema = postgresql_engine

    tables = inspect(engine).get_table_names(schema=schema)

    assert "datalogs" in tables
    assert "telemetry_samples" in tables


def test_postgresql_datalog_persistence(db_session):
    datalog = create_datalog(db_session)

    db_session.commit()

    stored = db_session.get(DatalogModel, datalog.id)

    assert stored is not None
    assert stored.filename == "postgresql_test.csv"
    assert stored.created_at.tzinfo is not None


def test_postgresql_telemetry_persistence(db_session):
    datalog = create_datalog(db_session)

    sample = TelemetrySampleModel(
        datalog_id=datalog.id,
        timestamp=1.5,
        rpm=3500.0,
        boost=12.3,
        oil_temp=None,
    )

    db_session.add(sample)
    db_session.commit()

    stored = db_session.get(TelemetrySampleModel, sample.id)

    assert stored is not None
    assert stored.timestamp == pytest.approx(1.5)
    assert stored.rpm == pytest.approx(3500.0)
    assert stored.boost == pytest.approx(12.3)
    assert stored.oil_temp is None


def test_postgresql_telemetry_pagination(db_session):
    datalog = create_datalog(db_session)

    db_session.add_all(
        [
            TelemetrySampleModel(
                datalog_id=datalog.id,
                timestamp=float(index),
                rpm=1000.0 + index,
            )
            for index in range(10)
        ]
    )

    db_session.commit()

    statement = (
        select(TelemetrySampleModel)
        .where(TelemetrySampleModel.datalog_id == datalog.id)
        .order_by(TelemetrySampleModel.timestamp)
        .offset(3)
        .limit(4)
    )

    samples = db_session.scalars(statement).all()

    assert len(samples) == 4
    assert [sample.timestamp for sample in samples] == [
        3.0,
        4.0,
        5.0,
        6.0,
    ]


def test_postgresql_metrics_aggregation(db_session):
    datalog = create_datalog(db_session)

    db_session.add_all(
        [
            TelemetrySampleModel(
                datalog_id=datalog.id,
                timestamp=float(index),
                boost=boost,
            )
            for index, boost in enumerate([5.0, 10.0, 15.0, None])
        ]
    )

    db_session.commit()

    statement = select(
        func.min(TelemetrySampleModel.boost),
        func.max(TelemetrySampleModel.boost),
        func.avg(TelemetrySampleModel.boost),
    ).where(TelemetrySampleModel.datalog_id == datalog.id)

    minimum, maximum, average = db_session.execute(statement).one()

    assert minimum == pytest.approx(5.0)
    assert maximum == pytest.approx(15.0)
    assert average == pytest.approx(10.0)


def test_postgresql_transaction_rollback(db_session):
    datalog = create_datalog(db_session)
    datalog_id = datalog.id

    db_session.rollback()

    assert db_session.get(DatalogModel, datalog_id) is None


def test_postgresql_cascade_deletion(db_session):
    datalog = create_datalog(db_session)
    datalog_id = datalog.id

    db_session.add(
        TelemetrySampleModel(
            datalog_id=datalog_id,
            timestamp=1.0,
            rpm=2500.0,
        )
    )

    db_session.commit()

    db_session.delete(datalog)
    db_session.commit()

    count = db_session.scalar(
        select(func.count())
        .select_from(TelemetrySampleModel)
        .where(TelemetrySampleModel.datalog_id == datalog_id)
    )

    assert db_session.get(DatalogModel, datalog_id) is None
    assert count == 0
