import { useEffect, useState } from "react";

import { getAllDatalogTelemetry } from "../api/datalogs";
import type { TelemetrySample } from "../types/telemetry";

type ChartRequest = {
  datalogId: number;
};

type ChartState =
  | { status: "idle" }
  | {
      status: "loading";
      request: ChartRequest;
    }
  | {
      status: "success";
      request: ChartRequest;
      data: TelemetrySample[];
    }
  | {
      status: "error";
      request: ChartRequest;
      message: string;
    };

const EMPTY_SAMPLES: TelemetrySample[] = [];

export function useChartTelemetry(datalogId: number | null) {
  const [state, setState] = useState<ChartState>({
    status: "idle",
  });

  const stateRequest = state.status === "idle" ? null : state.request;

  const stateDatalogId = stateRequest?.datalogId ?? null;

  if (datalogId !== stateDatalogId) {
    setState(
      datalogId === null
        ? { status: "idle" }
        : {
            status: "loading",
            request: { datalogId },
          },
    );
  }

  useEffect(() => {
    if (stateRequest === null) return;

    const request = stateRequest;
    const controller = new AbortController();

    async function fetchChartTelemetry() {
      try {
        const data = await getAllDatalogTelemetry(
          request.datalogId,
          controller.signal,
        );

        if (!controller.signal.aborted) {
          setState((previousState) => {
            if (
              previousState.status !== "loading" ||
              previousState.request !== request
            ) {
              return previousState;
            }

            return {
              status: "success",
              request,
              data,
            };
          });
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setState((previousState) => {
            if (
              previousState.status !== "loading" ||
              previousState.request !== request
            ) {
              return previousState;
            }

            return {
              status: "error",
              request,
              message:
                err instanceof Error
                  ? err.message
                  : "Failed to load chart telemetry",
            };
          });
        }
      }
    }

    void fetchChartTelemetry();

    return () => {
      controller.abort();
    };
  }, [stateRequest]);

  const isCurrentRequest = datalogId !== null && datalogId === stateDatalogId;

  const samples =
    isCurrentRequest && state.status === "success" ? state.data : EMPTY_SAMPLES;

  const loading =
    datalogId !== null && (!isCurrentRequest || state.status === "loading");

  const error =
    isCurrentRequest && state.status === "error" ? state.message : null;

  function retry() {
    setState((previousState) => {
      if (previousState.status !== "error") {
        return previousState;
      }

      return {
        status: "loading",
        request: { ...previousState.request },
      };
    });
  }

  return {
    samples,
    loading,
    error,
    retry,
  };
}
