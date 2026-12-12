import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getDatalogMetrics } from "../../src/api/datalogs";
import { useMetrics } from "../../src/hooks/useMetrics";
import type { TelemetryMetrics } from "../../src/types/telemetry";

import { createMetrics } from "../mocks/fixtures";
import { createDeferred } from "../mocks/deferred";

vi.mock("../../src/api/datalogs");

const mockGetMetrics = vi.mocked(getDatalogMetrics);

beforeEach(() => {
  mockGetMetrics.mockReset();
});

describe("useMetrics", () => {
  it("remains idle without a selected datalog", () => {
    const { result } = renderHook(() => useMetrics(null));

    expect(result.current.metrics).toBeNull();
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();

    expect(mockGetMetrics).not.toHaveBeenCalled();
  });

  it("retrieves metrics for the selected datalog", async () => {
    const request = createDeferred<TelemetryMetrics>();
    const metrics = createMetrics();

    mockGetMetrics.mockReturnValueOnce(request.promise);

    const { result } = renderHook(() => useMetrics(1));

    expect(result.current.loading).toBe(true);

    await act(async () => {
      request.resolve(metrics);
    });

    expect(result.current.metrics).toEqual(metrics);
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it("exposes an error and successfully retries", async () => {
    const metrics = createMetrics();

    mockGetMetrics
      .mockRejectedValueOnce(new Error("Metrics unavailable"))
      .mockResolvedValueOnce(metrics);

    const { result } = renderHook(() => useMetrics(1));

    await waitFor(() => {
      expect(result.current.error).toBe("Metrics unavailable");
    });

    act(() => {
      result.current.retry();
    });

    await waitFor(() => {
      expect(result.current.metrics).toEqual(metrics);
    });

    expect(result.current.error).toBeNull();
    expect(result.current.loading).toBe(false);
  });

  it("ignores stale metrics after switching datalogs", async () => {
    const oldRequest = createDeferred<TelemetryMetrics>();
    const newRequest = createDeferred<TelemetryMetrics>();

    const oldMetrics = createMetrics();

    const newMetrics = {
      ...createMetrics(),
      rpm: {
        minimum: 1000,
        maximum: 7000,
        average: 4000,
      },
    };

    mockGetMetrics
      .mockReturnValueOnce(oldRequest.promise)
      .mockReturnValueOnce(newRequest.promise);

    const { result, rerender } = renderHook(({ id }) => useMetrics(id), {
      initialProps: { id: 1 },
    });

    const oldSignal = mockGetMetrics.mock.calls[0][1];

    rerender({ id: 2 });

    expect(oldSignal?.aborted).toBe(true);
    expect(result.current.metrics).toBeNull();

    await act(async () => {
      newRequest.resolve(newMetrics);
    });

    await act(async () => {
      oldRequest.resolve(oldMetrics);
    });

    expect(result.current.metrics).toEqual(newMetrics);
    expect(result.current.error).toBeNull();
  });

  it("clears metrics when the datalog is deselected", async () => {
    const metrics = createMetrics();

    mockGetMetrics.mockResolvedValueOnce(metrics);

    const initialProps: { id: number | null } = {
      id: 1,
    };

    const { result, rerender } = renderHook(({ id }) => useMetrics(id), {
      initialProps,
    });

    await waitFor(() => {
      expect(result.current.metrics).toEqual(metrics);
    });

    rerender({ id: null });

    expect(result.current.metrics).toBeNull();
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it("does not retry a successful request", async () => {
    const metrics = createMetrics();

    mockGetMetrics.mockResolvedValueOnce(metrics);

    const { result } = renderHook(() => useMetrics(1));

    await waitFor(() => {
      expect(result.current.metrics).toEqual(metrics);
    });

    act(() => {
      result.current.retry();
    });

    expect(mockGetMetrics).toHaveBeenCalledTimes(1);
  });

  it("aborts an active request when unmounted", async () => {
    const request = createDeferred<TelemetryMetrics>();

    mockGetMetrics.mockReturnValueOnce(request.promise);

    const { unmount } = renderHook(() => useMetrics(1));

    const signal = mockGetMetrics.mock.calls[0][1];

    unmount();

    expect(signal?.aborted).toBe(true);

    await act(async () => {
      request.resolve(createMetrics());
    });
  });
});
