import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { deleteDatalog } from "../../src/api/datalogs";
import { useDeleteDatalog } from "../../src/hooks/useDeleteDatalog";

import { createDeferred } from "../mocks/deferred";

vi.mock("../../src/api/datalogs");

const mockDeleteDatalog = vi.mocked(deleteDatalog);

beforeEach(() => {
  mockDeleteDatalog.mockReset();
});

describe("useDeleteDatalog", () => {
  it("starts in an idle state", () => {
    const { result } = renderHook(() => useDeleteDatalog());

    expect(result.current.deleting).toBe(false);
    expect(result.current.error).toBeNull();
    expect(mockDeleteDatalog).not.toHaveBeenCalled();
  });

  it("tracks the deletion lifecycle", async () => {
    const request = createDeferred<void>();

    mockDeleteDatalog.mockReturnValueOnce(request.promise);

    const { result } = renderHook(() => useDeleteDatalog());

    let deletePromise!: Promise<void>;

    act(() => {
      deletePromise = result.current.remove(42);
    });

    expect(result.current.deleting).toBe(true);
    expect(result.current.error).toBeNull();
    expect(mockDeleteDatalog).toHaveBeenCalledWith(42);

    await act(async () => {
      request.resolve(undefined);
      await deletePromise;
    });

    expect(result.current.deleting).toBe(false);
  });

  it("exposes a deletion error and rejects the operation", async () => {
    const error = new Error("Datalog not found");

    mockDeleteDatalog.mockRejectedValueOnce(error);

    const { result } = renderHook(() => useDeleteDatalog());

    await act(async () => {
      await expect(result.current.remove(42)).rejects.toBe(error);
    });

    expect(result.current.error).toBe("Datalog not found");
    expect(result.current.deleting).toBe(false);
  });

  it("allows a deletion error to be cleared", async () => {
    mockDeleteDatalog.mockRejectedValueOnce(new Error("Deletion failed"));

    const { result } = renderHook(() => useDeleteDatalog());

    await act(async () => {
      await expect(result.current.remove(42)).rejects.toThrow(
        "Deletion failed",
      );
    });

    act(() => {
      result.current.clearError();
    });

    expect(result.current.error).toBeNull();
  });

  it("allows another deletion after a failed operation", async () => {
    mockDeleteDatalog
      .mockRejectedValueOnce(new Error("Deletion failed"))
      .mockResolvedValueOnce(undefined);

    const { result } = renderHook(() => useDeleteDatalog());

    await act(async () => {
      await expect(result.current.remove(42)).rejects.toThrow(
        "Deletion failed",
      );
    });

    await act(async () => {
      await result.current.remove(42);
    });

    expect(result.current.error).toBeNull();
    expect(result.current.deleting).toBe(false);
    expect(mockDeleteDatalog).toHaveBeenCalledTimes(2);
  });

  it("handles non-Error rejection values", async () => {
    mockDeleteDatalog.mockRejectedValueOnce("Unexpected failure");

    const { result } = renderHook(() => useDeleteDatalog());

    await act(async () => {
      await expect(result.current.remove(42)).rejects.toBe(
        "Unexpected failure",
      );
    });

    expect(result.current.error).toBe("Failed to delete datalog.");
    expect(result.current.deleting).toBe(false);
  });

  it("prevents overlapping deletion requests", async () => {
    const request = createDeferred<void>();

    mockDeleteDatalog.mockReturnValueOnce(request.promise);

    const { result } = renderHook(() => useDeleteDatalog());

    let firstDeletion!: Promise<void>;

    await act(async () => {
      firstDeletion = result.current.remove(42);

      await expect(result.current.remove(43)).rejects.toThrow(
        "A deletion request is already in progress.",
      );
    });

    expect(mockDeleteDatalog).toHaveBeenCalledTimes(1);
    expect(result.current.deleting).toBe(true);
    expect(result.current.error).toBeNull();

    await act(async () => {
      request.resolve(undefined);
      await firstDeletion;
    });

    expect(result.current.deleting).toBe(false);
  });
});
