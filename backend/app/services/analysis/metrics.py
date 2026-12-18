from backend.app.database.repositories.datalog import DatalogRepository
from backend.app.models.metrics import TelemetryMetrics


class TelemetryMetricsServices:
    """Coordinate telemetry statistics retrieval."""

    def __init__(self, repository: DatalogRepository):
        self.repository = repository

    def get_metrics(
        self,
        datalog_id: int,
        *,
        public_only: bool = False,
    ) -> TelemetryMetrics | None:
        """Retrieve metrics for an accessible datalog."""

        datalog = self.repository.get_by_id(
            datalog_id,
            public_only=public_only,
        )

        if datalog is None:
            return None

        return self.repository.get_telemetry_statistics(datalog_id)
