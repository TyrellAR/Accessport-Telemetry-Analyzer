import type { MetricStatistics } from "../../types/telemetry";

interface MetricCardProps {
  title: string;
  unit: string;
  statistics: MetricStatistics;
  precision?: number;
}

export function MetricCard({
  title,
  unit,
  statistics,
  precision = 2,
}: MetricCardProps) {
  function formatValue(value: number | null): string {
    if (value === null || !Number.isFinite(value)) {
      return "—";
    }

    return value.toLocaleString(undefined, {
      minimumFractionDigits: precision,
      maximumFractionDigits: precision,
    });
  }

  return (
    <article className="metric-card">
      <h3 className="metric-card-title">{title}</h3>

      <div className="metric-card-average">
        <span className="metric-card-value">
          {formatValue(statistics.average)}
        </span>

        <span className="metric-card-unit">{unit}</span>
      </div>

      <span className="metric-card-label">Average</span>

      <dl className="metric-card-statistics">
        <div>
          <dt>Minimum</dt>
          <dd>{formatValue(statistics.minimum)}</dd>
        </div>

        <div>
          <dt>Maximum</dt>
          <dd>{formatValue(statistics.maximum)}</dd>
        </div>
      </dl>
    </article>
  );
}
