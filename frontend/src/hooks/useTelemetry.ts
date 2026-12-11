import { useEffect, useState } from "react";

import { getDatalogTelemetry } from "../api/datalogs";
import type { TelemetryPageResponse } from "../types/telemetry";

// Request identity
type TelemetryRequest = {
  datalogId: number;
  limit: number;
  offset: number;
};

// Request lifecycle state
type TelemetryState =
  | {
      status: "idle";
    }
  | {
      status: "loading";
      request: TelemetryRequest;
    }
  | {
      status: "success";
      request: TelemetryRequest;
      data: TelemetryPageResponse;
    }
  | {
      status: "error";
      request: TelemetryRequest;
      message: string;
    };

// Request comparison helper
function areRequestsEqual(
  first: TelemetryRequest | null,
  second: TelemetryRequest | null,
): boolean {
  if (first === null || second === null) {
    return first === second;
  }

  return (
    first.datalogId === second.datalogId &&
    first.limit === second.limit &&
    first.offset === second.offset
  );
}

// Custom React hook
export function useTelemetry(
  datalogId: number | null,
  limit = 100,
  offset = 0,
) {
  // State declaration
  const [state, setState] = useState<TelemetryState>({
    status: "idle",
  });

  // Construct the requested telemetry page
  const currentRequest: TelemetryRequest | null =
    datalogId === null
      ? null
      : {
          datalogId,
          limit,
          offset,
        };

  // Extract the request represented by our state
  const stateRequest = state.status === "idle" ? null : state.request;

  // Synchronize state when the request changes
  if (!areRequestsEqual(currentRequest, stateRequest)) {
    setState(
      currentRequest === null
        ? { status: "idle" }
        : {
            status: "loading",
            request: currentRequest,
          },
    );
  }

  // Asynchronous fetching
  // To be updated in Task 6.6.5
  useEffect(() => {
    if (stateRequest === null) {
      return;
    }
    const request = stateRequest;
    const controller = new AbortController();

    async function fetchTelemetry() {
      try {
        const data = await getDatalogTelemetry(
          request.datalogId,
          request.limit,
          request.offset,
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
                err instanceof Error ? err.message : "Failed to load telemetry",
            };
          });
        }
      }
    }

    void fetchTelemetry();

    return () => {
      controller.abort();
    };
  }, [stateRequest]);

  // Determine whether the stored state matches the current request
  const isCurrentRequest =
    currentRequest !== null && areRequestsEqual(currentRequest, stateRequest);

  // Extract the successful response for the current request
  const page =
    isCurrentRequest && state.status === "success" ? state.data : null;

  // Derive telemetry and pagination metadata
  const telemetry = page?.samples ?? [];
  const total = page?.total ?? 0;

  // Derive request lifecycle indicators
  const loading =
    currentRequest !== null &&
    (!isCurrentRequest || state.status === "loading");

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
    telemetry,
    total,
    page,
    loading,
    error,
    retry,
  };
}
