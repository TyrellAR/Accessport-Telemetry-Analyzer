import { useMemo, useState } from "react";

import {
  DEFAULT_TELEMETRY_SENSOR,
  TELEMETRY_SENSORS,
} from "../../config/telemetrySensors";

import type { TelemetrySensorKey } from "../../config/telemetrySensors";

import type { TelemetrySample } from "../../types/telemetry";

import { TelemetryChart } from "./TelemetryChart";
import "./TelemetryVisualization.css";

interface TelemetryVisualizationProps {
  samples: TelemetrySample[];
  loading: boolean;
  error: string | null;
  datalogId: number | null;
}

interface ChartControlsProps {
  samples: TelemetrySample[];
}

function ChartControls({ samples }: ChartControlsProps) {
  const [selectedSensor, setSelectedSensor] = useState<TelemetrySensorKey>(
    DEFAULT_TELEMETRY_SENSOR,
  );

  const [startIndex, setStartIndex] = useState(0);

  const [endIndex, setEndIndex] = useState(samples.length - 1);

  const sensor =
    TELEMETRY_SENSORS.find((item) => item.key === selectedSensor) ??
    TELEMETRY_SENSORS[0];

  const visibleSamples = useMemo(
    () => samples.slice(startIndex, endIndex + 1),
    [samples, startIndex, endIndex],
  );

  const startTime = samples[startIndex].timestamp;
  const endTime = samples[endIndex].timestamp;

  const isFullRange = startIndex === 0 && endIndex === samples.length - 1;

  function handleSensorChange(value: string) {
    const nextSensor = TELEMETRY_SENSORS.find((item) => item.key === value);

    if (nextSensor) {
      setSelectedSensor(nextSensor.key);
    }
  }

  function resetRange() {
    setStartIndex(0);
    setEndIndex(samples.length - 1);
  }

  return (
    <div className="telemetry-visualization">
      <div className="chart-toolbar">
        <label className="chart-sensor-control">
          <span>Sensor channel</span>

          <select
            value={selectedSensor}
            onChange={(event) => handleSensorChange(event.target.value)}
          >
            {TELEMETRY_SENSORS.map((item) => (
              <option key={item.key} value={item.key}>
                {item.label}
              </option>
            ))}
          </select>
        </label>

        <button type="button" onClick={resetRange} disabled={isFullRange}>
          Reset range
        </button>
      </div>

      <TelemetryChart samples={visibleSamples} sensor={sensor} />

      {samples.length > 1 && (
        <div className="chart-range-controls">
          <label className="chart-range-control">
            <span>Start time: {startTime.toFixed(2)} s</span>

            <input
              type="range"
              min={0}
              max={samples.length - 1}
              step={1}
              value={startIndex}
              aria-valuetext={`${startTime.toFixed(2)} seconds`}
              onChange={(event) => {
                const nextIndex = Number(event.target.value);

                setStartIndex(Math.min(nextIndex, endIndex));
              }}
            />
          </label>

          <label className="chart-range-control">
            <span>End time: {endTime.toFixed(2)} s</span>

            <input
              type="range"
              min={0}
              max={samples.length - 1}
              step={1}
              value={endIndex}
              aria-valuetext={`${endTime.toFixed(2)} seconds`}
              onChange={(event) => {
                const nextIndex = Number(event.target.value);

                setEndIndex(Math.max(nextIndex, startIndex));
              }}
            />
          </label>
        </div>
      )}

      <div className="chart-summary">
        <span>
          Displaying {visibleSamples.length.toLocaleString()} of{" "}
          {samples.length.toLocaleString()} samples
        </span>

        <span>
          {startTime.toFixed(2)} s – {endTime.toFixed(2)} s
        </span>
      </div>
    </div>
  );
}

export function TelemetryVisualization({
  samples,
  loading,
  error,
  datalogId,
}: TelemetryVisualizationProps) {
  if (datalogId === null) {
    return <p>Select a datalog to view visualization.</p>;
  }

  if (loading) {
    return <p role="status">Loading chart telemetry...</p>;
  }

  if (error !== null) {
    return <p role="alert">Chart error: {error}</p>;
  }

  if (samples.length === 0) {
    return <p role="status">No telemetry samples are available.</p>;
  }

  return <ChartControls key={datalogId} samples={samples} />;
}
