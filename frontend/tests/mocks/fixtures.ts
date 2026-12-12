import type { Datalog } from "../../src/types/datalog";

import type {
  TelemetrySample,
  TelemetryPageResponse,
  TelemetryMetrics,
} from "../../src/types/telemetry";

export function createDatalog(overrides: Partial<Datalog> = {}): Datalog {
  return {
    id: 1,
    filename: "datalog57.csv",
    accessport_model: "AP3-SUB-004",
    firmware_version: "1.7.6.0-28208",
    vehicle: "2021 USDM WRX MT CCF Gen2",
    reflash_tune: "Stage1+BigSF 93 v400.ptm",
    realtime_tune: "Stage1+BigSF 93 v400.ptm",
    created_at: "2026-12-11T12:00:00Z",
    ...overrides,
  };
}

export function createTelemetrySample(
  overrides: Partial<TelemetrySample> = {},
): TelemetrySample {
  return {
    timestamp: 0,
    rpm: 3000,
    speed: 45,
    coolant_temp: 190,
    boost: 12.3,
    boost_ext: null,
    afr: 11.2,
    intake_temp: 85,
    intake_temp_manifold: null,
    throttle_position: 65,
    fuel_pressure: null,
    fuel_pressure_target: null,
    map: null,
    ignition_timing: 15,
    inj_duty_cycle: null,
    inj_pulse_width: null,
    maf_corrected: null,
    load: null,
    oil_temp: 210,
    ...overrides,
  };
}

export function createTelemetryPage(
  total: number,
  limit = 100,
  offset = 0,
): TelemetryPageResponse {
  const count = Math.max(0, Math.min(limit, total - offset));

  return {
    total,
    limit,
    offset,
    samples: Array.from({ length: count }, (_, index) =>
      createTelemetrySample({
        timestamp: (offset + index) / 10,
      }),
    ),
  };
}

export function createMetrics(): TelemetryMetrics {
  return {
    rpm: {
      minimum: 750,
      maximum: 6500,
      average: 3000,
    },
    boost: {
      minimum: -10,
      maximum: 20,
      average: 5,
    },
    afr: {
      minimum: 10.5,
      maximum: 15,
      average: 12.5,
    },
    coolant_temp: {
      minimum: 175,
      maximum: 205,
      average: 190,
    },
  };
}
