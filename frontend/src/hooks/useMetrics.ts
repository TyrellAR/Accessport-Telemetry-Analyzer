import { useEffect, useState } from "react";

import { getDatalogMetrics } from "../api/datalogs";
import type { TelemetryMetrics } from "../types/telemetry";

type MetricsRequest = {
  datalogId: number;
};

type MetricsState =
  | { status: "idle" }
  | { status: "loading"; request: MetricsRequest }
  | {
      status: "success";
      request: MetricsRequest;
      data: TelemetryMetrics;
    }
  | {
      status: "error";
      request: MetricsRequest;
      message: string;
    };

export function useMetrics(datalogId: number | null) {
  const [state, setState] = useState<MetricsState>({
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

    async function fetchMetrics() {
      try {
        const data = await getDatalogMetrics(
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
                  : "Failed to load telemetry metrics",
            };
          });
        }
      }
    }

    void fetchMetrics();

    return () => {
      controller.abort();
    };
  }, [stateRequest]);

  const isCurrentRequest = datalogId !== null && datalogId === stateDatalogId;

  const metrics =
    isCurrentRequest && state.status === "success" ? state.data : null;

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
    metrics,
    loading,
    error,
    retry,
  };
}
