import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { TelemetrySample } from "../../types/telemetry";
import type { TelemetrySensorConfig } from "../../config/telemetrySensors";

interface TelemetryChartProps {
  samples: TelemetrySample[];
  sensor: TelemetrySensorConfig;
}

export function TelemetryChart({ samples, sensor }: TelemetryChartProps) {
  const validSampleCount = samples.reduce((count, sample) => {
    const value = sample[sensor.key];

    return value !== null && Number.isFinite(value) ? count + 1 : count;
  }, 0);

  const hasSensorData = validSampleCount > 0;

  if (samples.length === 0) {
    return (
      <p role="status">No telemetry samples are available in this range.</p>
    );
  }

  if (!hasSensorData) {
    return (
      <p role="status">
        No {sensor.label.toLowerCase()} data is available in this range.
      </p>
    );
  }

  return (
    <div
      className="telemetry-chart"
      role="group"
      aria-label={`${sensor.label} over time`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={samples}
          margin={{
            top: 16,
            right: 20,
            bottom: 24,
            left: 8,
          }}
        >
          <CartesianGrid stroke="#334155" strokeDasharray="3 3" />

          <XAxis
            dataKey="timestamp"
            type="number"
            domain={[
              (dataMin: number) =>
                dataMin === samples[samples.length - 1].timestamp
                  ? dataMin - 0.5
                  : dataMin,

              (dataMax: number) =>
                dataMax === samples[0].timestamp ? dataMax + 0.5 : dataMax,
            ]}
            stroke="#94a3b8"
            tick={{ fontSize: 12 }}
            tickFormatter={(value: number) => `${value.toFixed(1)}s`}
            label={{
              value: "Time (seconds)",
              position: "insideBottom",
              offset: -12,
              fill: "#94a3b8",
            }}
          />

          <YAxis
            type="number"
            domain={["auto", "auto"]}
            stroke="#94a3b8"
            tick={{ fontSize: 12 }}
            width={72}
            tickFormatter={(value: number) => value.toFixed(sensor.precision)}
            label={{
              value: sensor.unit,
              angle: -90,
              position: "insideLeft",
              fill: "#94a3b8",
            }}
          />

          <Tooltip
            contentStyle={{
              backgroundColor: "#111827",
              border: "1px solid #374151",
              borderRadius: "8px",
            }}
            labelStyle={{
              color: "#cbd5e1",
            }}
            labelFormatter={(label) => `Time: ${Number(label).toFixed(2)} s`}
            formatter={(value) => {
              const formattedValue =
                typeof value === "number" && Number.isFinite(value)
                  ? `${value.toFixed(sensor.precision)} ${sensor.unit}`
                  : "N/A";

              return [formattedValue, sensor.label];
            }}
          />

          <Line
            type="linear"
            dataKey={sensor.key}
            name={sensor.label}
            stroke={sensor.color}
            strokeWidth={1.5}
            dot={validSampleCount === 1}
            activeDot={{ r: 4 }}
            connectNulls={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
