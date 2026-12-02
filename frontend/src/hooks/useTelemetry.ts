import { useEffect, useState } from "react";

import { getDatalogTelemetry } from "../api/datalogs";
import type { TelemetrySample } from "../types/telemetry";

type TelemetryState =
  | {
      status: "idle";
    }
  | {
      status: "loading";
      datalogId: number;
    }
  | {
      status: "success";
      datalogId: number;
      samples: TelemetrySample[];
    }
  | {
      status: "error";
      datalogId: number;
      message: string;
    };

export function useTelemetry(datalogId: number | null) {
  const [state, setState] = useState<TelemetryState>({
    status: "idle",
  });

  const stateDatalogId = state.status === "idle" ? null : state.datalogId;

  if (stateDatalogId !== datalogId) {
    setState(
      datalogId === null
        ? { status: "idle" }
        : { status: "loading", datalogId },
    );
  }

  useEffect(() => {
    if (datalogId === null) {
      return;
    }

    const selectedId = datalogId;
    const controller = new AbortController();

    async function fetchTelemetry() {
      try {
        const data = await getDatalogTelemetry(
          selectedId,
          100,
          0,
          controller.signal,
        );

        if (!controller.signal.aborted) {
          setState({
            status: "success",
            datalogId: selectedId,
            samples: data,
          });
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setState({
            status: "error",
            datalogId: selectedId,
            message:
              err instanceof Error ? err.message : "Failed to load telemetry",
          });
        }
      }
    }

    void fetchTelemetry();

    return () => {
      controller.abort();
    };
  }, [datalogId]);

  const isCurrentDatalog =
    state.status !== "idle" && state.datalogId === datalogId;

  const telemetry =
    isCurrentDatalog && state.status === "success" ? state.samples : [];

  const loading =
    datalogId !== null && (!isCurrentDatalog || state.status === "loading");

  const error =
    isCurrentDatalog && state.status === "error" ? state.message : null;

  return { telemetry, loading, error };
}
