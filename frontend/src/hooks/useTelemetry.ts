import { useEffect, useState } from "react";

import { getDatalogTelemetry } from "../api/datalogs";
import type { TelemetrySample } from "../types/telemetry";

export function useTelemetry(datalogId: number | null) {
  const [result, setResult] = useState<{
    datalogId: number;
    samples: TelemetrySample[];
  } | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (datalogId === null) {
      return;
    }

    const selectedId = datalogId;
    const controller = new AbortController();

    async function fetchTelemetry() {
      setLoading(true);
      setError(null);

      try {
        const data = await getDatalogTelemetry(
          selectedId,
          100,
          0,
          controller.signal,
        );

        if (!controller.signal.aborted) {
          setResult({
            datalogId: selectedId,
            samples: data,
          });
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error ? err.message : "Failed to load telemetry",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void fetchTelemetry();

    return () => {
      controller.abort();
    };
  }, [datalogId]);

  const telemetry = result?.datalogId === datalogId ? result.samples : [];

  return { telemetry, loading, error };
}
