import { apiGet, apiPostFile, apiDelete } from "./client";

import type { Datalog } from "../types/datalog";

import type {
  TelemetryPageResponse,
  TelemetryMetrics,
  TelemetrySample,
} from "../types/telemetry";

const CHART_BATCH_SIZE = 1000;
const MAX_CHART_SAMPLES = 20_000;

export function getDatalogs(signal?: AbortSignal): Promise<Datalog[]> {
  return apiGet<Datalog[]>("/logs", signal);
}

export function getDatalogById(
  id: number,
  signal?: AbortSignal,
): Promise<Datalog> {
  return apiGet<Datalog>(`/logs/${id}`, signal);
}

export function getDatalogTelemetry(
  id: number,
  limit = 100,
  offset = 0,
  signal?: AbortSignal,
): Promise<TelemetryPageResponse> {
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  });

  return apiGet<TelemetryPageResponse>(
    `/logs/${id}/telemetry?${params.toString()}`,
    signal,
  );
}
export async function getAllDatalogTelemetry(
  id: number,
  signal?: AbortSignal,
): Promise<TelemetrySample[]> {
  signal?.throwIfAborted();

  const firstPage = await getDatalogTelemetry(id, CHART_BATCH_SIZE, 0, signal);

  signal?.throwIfAborted();

  const total = firstPage.total;

  if (!Number.isSafeInteger(total) || total < 0) {
    throw new Error("Invalid telemetry sample count.");
  }

  if (total > MAX_CHART_SAMPLES) {
    throw new Error(
      `This datalog contains ${total.toLocaleString()} samples. ` +
        `Chart visualization currently supports up to ` +
        `${MAX_CHART_SAMPLES.toLocaleString()} samples.`,
    );
  }

  if (
    firstPage.offset !== 0 ||
    firstPage.limit !== CHART_BATCH_SIZE ||
    firstPage.samples.length !== Math.min(CHART_BATCH_SIZE, total)
  ) {
    throw new Error("Invalid initial telemetry page.");
  }

  const samples: TelemetrySample[] = [...firstPage.samples];

  while (samples.length < total) {
    signal?.throwIfAborted();

    const offset = samples.length;

    const page = await getDatalogTelemetry(
      id,
      CHART_BATCH_SIZE,
      offset,
      signal,
    );

    signal?.throwIfAborted();

    if (
      page.total !== total ||
      page.offset !== offset ||
      page.limit !== CHART_BATCH_SIZE ||
      page.samples.length !== Math.min(CHART_BATCH_SIZE, total - offset)
    ) {
      throw new Error(
        "Telemetry data changed or an incomplete page was received.",
      );
    }

    samples.push(...page.samples);
  }

  return samples;
}

export function getDatalogMetrics(
  id: number,
  signal?: AbortSignal,
): Promise<TelemetryMetrics> {
  return apiGet<TelemetryMetrics>(`/logs/${id}/metrics`, signal);
}

export function uploadDatalog(
  file: File,
  signal?: AbortSignal,
): Promise<Datalog> {
  return apiPostFile<Datalog>("/logs/upload", file, signal);
}

export function deleteDatalog(id: number, signal?: AbortSignal): Promise<void> {
  return apiDelete(`/logs/${id}`, signal);
}
