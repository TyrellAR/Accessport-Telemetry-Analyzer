import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getDatalogs } from "../../src/api/datalogs";
import { useDatalogs } from "../../src/hooks/useDatalogs";
import type { Datalog } from "../../src/types/datalog";

import { createDatalog } from "../mocks/fixtures";
import { createDeferred } from "../mocks/deferred";

vi.mock("../../src/api/datalogs");

const mockGetDatalogs = vi.mocked(getDatalogs);

beforeEach(() => {
  mockGetDatalogs.mockReset();
});

describe("useDatalogs", () => {
  it("starts in a loading state and retrieves datalogs", async () => {
    const request = createDeferred<Datalog[]>();
    const datalogs = [createDatalog()];

    mockGetDatalogs.mockReturnValueOnce(request.promise);

    const { result } = renderHook(() => useDatalogs());

    expect(result.current.loading).toBe(true);
    expect(result.current.datalogs).toEqual([]);
    expect(result.current.error).toBeNull();

    await act(async () => {
      request.resolve(datalogs);
    });

    expect(result.current.loading).toBe(false);
    expect(result.current.datalogs).toEqual(datalogs);
    expect(result.current.error).toBeNull();
  });

  it("handles an empty datalog collection", async () => {
    mockGetDatalogs.mockResolvedValueOnce([]);

    const { result } = renderHook(() => useDatalogs());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.datalogs).toEqual([]);
    expect(result.current.error).toBeNull();
  });

  it("exposes an initial retrieval error", async () => {
    mockGetDatalogs.mockRejectedValueOnce(new Error("Server unavailable"));

    const { result } = renderHook(() => useDatalogs());

    await waitFor(() => {
      expect(result.current.error).toBe("Server unavailable");
    });

    expect(result.current.loading).toBe(false);
  });

  it("refreshes the datalog collection", async () => {
    const original = [createDatalog({ id: 1 })];

    const updated = [createDatalog({ id: 1 }), createDatalog({ id: 2 })];

    mockGetDatalogs
      .mockResolvedValueOnce(original)
      .mockResolvedValueOnce(updated);

    const { result } = renderHook(() => useDatalogs());

    await waitFor(() => {
      expect(result.current.datalogs).toEqual(original);
    });

    await act(async () => {
      await result.current.refresh();
    });

    expect(result.current.datalogs).toEqual(updated);
    expect(result.current.loading).toBe(false);
    expect(mockGetDatalogs).toHaveBeenCalledTimes(2);
  });

  it("recovers from an error after refreshing", async () => {
    const datalogs = [createDatalog()];

    mockGetDatalogs
      .mockRejectedValueOnce(new Error("Request failed"))
      .mockResolvedValueOnce(datalogs);

    const { result } = renderHook(() => useDatalogs());

    await waitFor(() => {
      expect(result.current.error).toBe("Request failed");
    });

    await act(async () => {
      await result.current.refresh();
    });

    expect(result.current.error).toBeNull();
    expect(result.current.datalogs).toEqual(datalogs);
    expect(result.current.loading).toBe(false);
  });

  it("ignores an outdated request after refreshing", async () => {
    const oldRequest = createDeferred<Datalog[]>();
    const newRequest = createDeferred<Datalog[]>();

    const oldData = [createDatalog({ id: 1 })];
    const newData = [createDatalog({ id: 2 })];

    mockGetDatalogs
      .mockReturnValueOnce(oldRequest.promise)
      .mockReturnValueOnce(newRequest.promise);

    const { result } = renderHook(() => useDatalogs());

    const oldSignal = mockGetDatalogs.mock.calls[0][0];

    let refreshPromise!: Promise<void>;

    act(() => {
      refreshPromise = result.current.refresh();
    });

    expect(oldSignal?.aborted).toBe(true);

    await act(async () => {
      newRequest.resolve(newData);
      await refreshPromise;
    });

    await act(async () => {
      oldRequest.resolve(oldData);
    });

    expect(result.current.datalogs).toEqual(newData);
    expect(result.current.loading).toBe(false);
  });

  it("aborts the active request when unmounted", async () => {
    const request = createDeferred<Datalog[]>();

    mockGetDatalogs.mockReturnValueOnce(request.promise);

    const { unmount } = renderHook(() => useDatalogs());

    const signal = mockGetDatalogs.mock.calls[0][0];

    unmount();

    expect(signal?.aborted).toBe(true);

    await act(async () => {
      request.resolve([]);
    });
  });
});
