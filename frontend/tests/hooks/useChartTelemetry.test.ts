import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getAllDatalogTelemetry } from "../../src/api/datalogs";
import { useChartTelemetry } from "../../src/hooks/useChartTelemetry";
import type { TelemetrySample } from "../../src/types/telemetry";

import { createTelemetrySample } from "../mocks/fixtures";
import { createDeferred } from "../mocks/deferred";

vi.mock("../../src/api/datalogs");

const mockGetChartTelemetry = vi.mocked(getAllDatalogTelemetry);

beforeEach(() => {
  mockGetChartTelemetry.mockReset();
});

describe("useChartTelemetry", () => {
  it("remains idle without a selected datalog", () => {
    const { result } = renderHook(() => useChartTelemetry(null));

    expect(result.current.samples).toEqual([]);
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();

    expect(mockGetChartTelemetry).not.toHaveBeenCalled();
  });

  it("loads the complete telemetry collection", async () => {
    const request = createDeferred<TelemetrySample[]>();

    const samples = [
      createTelemetrySample({ timestamp: 0 }),
      createTelemetrySample({ timestamp: 1 }),
    ];

    mockGetChartTelemetry.mockReturnValueOnce(request.promise);

    const { result } = renderHook(() => useChartTelemetry(1));

    expect(result.current.loading).toBe(true);
    expect(result.current.samples).toEqual([]);

    await act(async () => {
      request.resolve(samples);
    });

    expect(result.current.samples).toEqual(samples);
    expect(result.current.loading).toBe(false);
  });

  it("handles an empty telemetry collection", async () => {
    mockGetChartTelemetry.mockResolvedValueOnce([]);

    const { result } = renderHook(() => useChartTelemetry(1));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.samples).toEqual([]);
    expect(result.current.error).toBeNull();
  });

  it("exposes an error and successfully retries", async () => {
    const samples = [createTelemetrySample()];

    mockGetChartTelemetry
      .mockRejectedValueOnce(new Error("Chart request failed"))
      .mockResolvedValueOnce(samples);

    const { result } = renderHook(() => useChartTelemetry(1));

    await waitFor(() => {
      expect(result.current.error).toBe("Chart request failed");
    });

    act(() => {
      result.current.retry();
    });

    await waitFor(() => {
      expect(result.current.samples).toEqual(samples);
    });

    expect(result.current.error).toBeNull();
    expect(result.current.loading).toBe(false);
  });

  it("ignores outdated chart data after switching datalogs", async () => {
    const oldRequest = createDeferred<TelemetrySample[]>();
    const newRequest = createDeferred<TelemetrySample[]>();

    const oldSamples = [createTelemetrySample({ rpm: 2000 })];
    const newSamples = [createTelemetrySample({ rpm: 5000 })];

    mockGetChartTelemetry
      .mockReturnValueOnce(oldRequest.promise)
      .mockReturnValueOnce(newRequest.promise);

    const { result, rerender } = renderHook(({ id }) => useChartTelemetry(id), {
      initialProps: { id: 1 },
    });

    const oldSignal = mockGetChartTelemetry.mock.calls[0][1];

    rerender({ id: 2 });

    expect(oldSignal?.aborted).toBe(true);
    expect(result.current.samples).toEqual([]);
    expect(result.current.loading).toBe(true);

    await act(async () => {
      newRequest.resolve(newSamples);
    });

    await act(async () => {
      oldRequest.resolve(oldSamples);
    });

    expect(result.current.samples).toEqual(newSamples);
    expect(result.current.error).toBeNull();
  });

  it("clears chart data when the datalog is deselected", async () => {
    const samples = [createTelemetrySample()];

    mockGetChartTelemetry.mockResolvedValueOnce(samples);

    const initialProps: { id: number | null } = {
      id: 1,
    };

    const { result, rerender } = renderHook(({ id }) => useChartTelemetry(id), {
      initialProps,
    });

    await waitFor(() => {
      expect(result.current.samples).toEqual(samples);
    });

    rerender({ id: null });

    expect(result.current.samples).toEqual([]);
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it("does not retry a successful request", async () => {
    const samples = [createTelemetrySample()];

    mockGetChartTelemetry.mockResolvedValueOnce(samples);

    const { result } = renderHook(() => useChartTelemetry(1));

    await waitFor(() => {
      expect(result.current.samples).toEqual(samples);
    });

    act(() => {
      result.current.retry();
    });

    expect(mockGetChartTelemetry).toHaveBeenCalledTimes(1);
  });

  it("aborts an active request when unmounted", async () => {
    const request = createDeferred<TelemetrySample[]>();

    mockGetChartTelemetry.mockReturnValueOnce(request.promise);

    const { unmount } = renderHook(() => useChartTelemetry(1));

    const signal = mockGetChartTelemetry.mock.calls[0][1];

    unmount();

    expect(signal?.aborted).toBe(true);

    await act(async () => {
      request.resolve([]);
    });
  });
});
