import type { TelemetrySample } from "../types/telemetry";

export type TelemetrySensorKey = Exclude<keyof TelemetrySample, "timestamp">;

export interface TelemetrySensorConfig {
  key: TelemetrySensorKey;
  label: string;
  unit: string;
  color: string;
  precision: number;
}

export const TELEMETRY_SENSORS: readonly TelemetrySensorConfig[] = [
  {
    key: "rpm",
    label: "Engine RPM",
    unit: "rpm",
    color: "#34d399",
    precision: 0,
  },
  {
    key: "boost",
    label: "Boost Pressure",
    unit: "psi",
    color: "#60a5fa",
    precision: 2,
  },
  {
    key: "afr",
    label: "Air-Fuel Ratio",
    unit: "AFR",
    color: "#fbbf24",
    precision: 2,
  },
  {
    key: "speed",
    label: "Vehicle Speed",
    unit: "mph",
    color: "#a78bfa",
    precision: 1,
  },
  {
    key: "coolant_temp",
    label: "Coolant Temperature",
    unit: "°F",
    color: "#fb7185",
    precision: 1,
  },
  {
    key: "oil_temp",
    label: "Oil Temperature",
    unit: "°F",
    color: "#f97316",
    precision: 1,
  },
  {
    key: "throttle_position",
    label: "Throttle Position",
    unit: "%",
    color: "#22d3ee",
    precision: 1,
  },
  {
    key: "ignition_timing",
    label: "Ignition Timing",
    unit: "°",
    color: "#e879f9",
    precision: 2,
  },
  {
    key: "intake_temp",
    label: "Intake Temperature",
    unit: "°F",
    color: "#a3e635",
    precision: 1,
  },
];

export const DEFAULT_TELEMETRY_SENSOR: TelemetrySensorKey = "boost";
