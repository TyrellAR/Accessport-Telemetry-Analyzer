import type { TelemetryMetrics as TelemetryMetricsData } from "../../types/telemetry";

import { MetricCard } from "./MetricCard";
import "./TelemetryMetrics.css";

interface TelemetryMetricsProps {
  metrics: TelemetryMetricsData | null;
  loading: boolean;
  error: string | null;
}

export function TelemetryMetrics({
  metrics,
  loading,
  error,
}: TelemetryMetricsProps) {
  if (loading) {
    return <p role="status">Loading telemetry metrics...</p>;
  }

  if (error !== null) {
    return <p role="alert">Metrics error: {error}</p>;
  }

  if (metrics === null) {
    return <p>Select a datalog to view metrics.</p>;
  }

  return (
    <div className="telemetry-metrics-grid">
      <MetricCard
        title="Engine RPM"
        unit="rpm"
        statistics={metrics.rpm}
        precision={0}
      />

      <MetricCard
        title="Boost Pressure"
        unit="psi"
        statistics={metrics.boost}
        precision={2}
      />

      <MetricCard
        title="Air-Fuel Ratio"
        unit="AFR"
        statistics={metrics.afr}
        precision={2}
      />

      <MetricCard
        title="Coolant Temperature"
        unit="°F"
        statistics={metrics.coolant_temp}
        precision={1}
      />
    </div>
  );
}
