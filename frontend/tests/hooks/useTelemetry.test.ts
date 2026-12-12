import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getDatalogTelemetry } from "../../src/api/datalogs";
import { useTelemetry } from "../../src/hooks/useTelemetry";
import type { TelemetryPageResponse } from "../../src/types/telemetry";

import { createTelemetryPage } from "../mocks/fixtures";
import { createDeferred } from "../mocks/deferred";

vi.mock("../../src/api/datalogs");

const mockGetTelemetry = vi.mocked(getDatalogTelemetry);

beforeEach(() => {
  mockGetTelemetry.mockReset();
});

describe("useTelemetry", () => {
  it("remains idle when no datalog is selected", () => {
    const { result } = renderHook(() => useTelemetry(null));

    expect(result.current.loading).toBe(false);
    expect(result.current.page).toBeNull();
    expect(result.current.telemetry).toEqual([]);
    expect(result.current.total).toBe(0);
    expect(result.current.error).toBeNull();

    expect(mockGetTelemetry).not.toHaveBeenCalled();
  });

  it("retrieves the requested telemetry page", async () => {
    const page = createTelemetryPage(250, 100, 0);

    mockGetTelemetry.mockResolvedValueOnce(page);

    const { result } = renderHook(() => useTelemetry(1));

    await waitFor(() => {
      expect(result.current.page).toEqual(page);
    });

    expect(result.current.telemetry).toEqual(page.samples);
    expect(result.current.total).toBe(250);
    expect(result.current.loading).toBe(false);

    expect(mockGetTelemetry).toHaveBeenCalledWith(
      1,
      100,
      0,
      expect.any(AbortSignal),
    );
  });

  it("handles an empty telemetry dataset", async () => {
    const page = createTelemetryPage(0);

    mockGetTelemetry.mockResolvedValueOnce(page);

    const { result } = renderHook(() => useTelemetry(1));

    await waitFor(() => {
      expect(result.current.page).toEqual(page);
    });

    expect(result.current.telemetry).toEqual([]);
    expect(result.current.total).toBe(0);
    expect(result.current.error).toBeNull();
  });

  it("retrieves a new page when the offset changes", async () => {
    const firstPage = createTelemetryPage(250, 100, 0);
    const secondPage = createTelemetryPage(250, 100, 100);

    mockGetTelemetry
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValueOnce(secondPage);

    const { result, rerender } = renderHook(
      ({ offset }) => useTelemetry(1, 100, offset),
      { initialProps: { offset: 0 } },
    );

    await waitFor(() => {
      expect(result.current.page).toEqual(firstPage);
    });

    rerender({ offset: 100 });

    await waitFor(() => {
      expect(result.current.page).toEqual(secondPage);
    });

    expect(mockGetTelemetry).toHaveBeenLastCalledWith(
      1,
      100,
      100,
      expect.any(AbortSignal),
    );
  });

  it("retrieves telemetry when the page size changes", async () => {
    const firstPage = createTelemetryPage(250, 100, 0);
    const secondPage = createTelemetryPage(250, 50, 0);

    mockGetTelemetry
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValueOnce(secondPage);

    const { result, rerender } = renderHook(
      ({ limit }) => useTelemetry(1, limit, 0),
      { initialProps: { limit: 100 } },
    );

    await waitFor(() => {
      expect(result.current.page).toEqual(firstPage);
    });

    rerender({ limit: 50 });

    await waitFor(() => {
      expect(result.current.page).toEqual(secondPage);
    });

    expect(result.current.telemetry).toHaveLength(50);
  });

  it("ignores stale telemetry after switching datalogs", async () => {
    const oldRequest = createDeferred<TelemetryPageResponse>();
    const newRequest = createDeferred<TelemetryPageResponse>();

    const oldPage = createTelemetryPage(100);
    const newPage = createTelemetryPage(50);

    mockGetTelemetry
      .mockReturnValueOnce(oldRequest.promise)
      .mockReturnValueOnce(newRequest.promise);

    const { result, rerender } = renderHook(({ id }) => useTelemetry(id), {
      initialProps: { id: 1 },
    });

    const oldSignal = mockGetTelemetry.mock.calls[0][3];

    rerender({ id: 2 });

    expect(oldSignal?.aborted).toBe(true);
    expect(result.current.loading).toBe(true);
    expect(result.current.page).toBeNull();

    await act(async () => {
      newRequest.resolve(newPage);
    });

    await act(async () => {
      oldRequest.resolve(oldPage);
    });

    expect(result.current.page).toEqual(newPage);
    expect(result.current.total).toBe(50);
    expect(result.current.error).toBeNull();
  });

  it("exposes an error and retries the same request", async () => {
    const page = createTelemetryPage(250, 50, 100);

    mockGetTelemetry
      .mockRejectedValueOnce(new Error("Telemetry unavailable"))
      .mockResolvedValueOnce(page);

    const { result } = renderHook(() => useTelemetry(1, 50, 100));

    await waitFor(() => {
      expect(result.current.error).toBe("Telemetry unavailable");
    });

    expect(result.current.loading).toBe(false);

    act(() => {
      result.current.retry();
    });

    await waitFor(() => {
      expect(result.current.page).toEqual(page);
    });

    expect(result.current.error).toBeNull();

    expect(mockGetTelemetry).toHaveBeenLastCalledWith(
      1,
      50,
      100,
      expect.any(AbortSignal),
    );
  });

  it("does not retry a successful request", async () => {
    const page = createTelemetryPage(100);

    mockGetTelemetry.mockResolvedValueOnce(page);

    const { result } = renderHook(() => useTelemetry(1));

    await waitFor(() => {
      expect(result.current.page).toEqual(page);
    });

    act(() => {
      result.current.retry();
    });

    expect(mockGetTelemetry).toHaveBeenCalledTimes(1);
  });

  it("clears telemetry when the datalog is deselected", async () => {
    const page = createTelemetryPage(100);

    mockGetTelemetry.mockResolvedValueOnce(page);

    const initialProps: { id: number | null } = {
      id: 1,
    };

    const { result, rerender } = renderHook(({ id }) => useTelemetry(id), {
      initialProps,
    });

    await waitFor(() => {
      expect(result.current.page).toEqual(page);
    });

    rerender({ id: null });

    expect(result.current.page).toBeNull();
    expect(result.current.telemetry).toEqual([]);
    expect(result.current.total).toBe(0);
    expect(result.current.loading).toBe(false);
  });

  it("aborts an active request when unmounted", async () => {
    const request = createDeferred<TelemetryPageResponse>();

    mockGetTelemetry.mockReturnValueOnce(request.promise);

    const { unmount } = renderHook(() => useTelemetry(1));

    const signal = mockGetTelemetry.mock.calls[0][3];

    unmount();

    expect(signal?.aborted).toBe(true);

    await act(async () => {
      request.resolve(createTelemetryPage(100));
    });
  });
});
