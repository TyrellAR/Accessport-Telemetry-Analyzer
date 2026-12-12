import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { uploadDatalog } from "../../src/api/datalogs";
import { useUploadDatalog } from "../../src/hooks/useUploadDatalog";
import type { Datalog } from "../../src/types/datalog";

import { createDatalog } from "../mocks/fixtures";
import { createDeferred } from "../mocks/deferred";

vi.mock("../../src/api/datalogs");

const mockUploadDatalog = vi.mocked(uploadDatalog);

function createFile() {
  return new File(["Time (sec),RPM\n0,3000\n"], "test.csv", {
    type: "text/csv",
  });
}

beforeEach(() => {
  mockUploadDatalog.mockReset();
});

describe("useUploadDatalog", () => {
  it("starts in an idle state", () => {
    const { result } = renderHook(() => useUploadDatalog());

    expect(result.current.uploading).toBe(false);
    expect(result.current.error).toBeNull();
    expect(mockUploadDatalog).not.toHaveBeenCalled();
  });

  it("tracks the upload lifecycle and returns the datalog", async () => {
    const request = createDeferred<Datalog>();
    const datalog = createDatalog();
    const file = createFile();

    mockUploadDatalog.mockReturnValueOnce(request.promise);

    const { result } = renderHook(() => useUploadDatalog());

    let uploadPromise!: Promise<Datalog>;

    act(() => {
      uploadPromise = result.current.upload(file);
    });

    expect(result.current.uploading).toBe(true);
    expect(result.current.error).toBeNull();
    expect(mockUploadDatalog).toHaveBeenCalledWith(file);

    await act(async () => {
      request.resolve(datalog);
      await expect(uploadPromise).resolves.toEqual(datalog);
    });

    expect(result.current.uploading).toBe(false);
  });

  it("exposes an upload error and rejects the operation", async () => {
    const error = new Error("Invalid CSV file");

    mockUploadDatalog.mockRejectedValueOnce(error);

    const { result } = renderHook(() => useUploadDatalog());

    await act(async () => {
      await expect(result.current.upload(createFile())).rejects.toBe(error);
    });

    expect(result.current.error).toBe("Invalid CSV file");
    expect(result.current.uploading).toBe(false);
  });

  it("clears an earlier error after a successful upload", async () => {
    const datalog = createDatalog();

    mockUploadDatalog
      .mockRejectedValueOnce(new Error("Upload failed"))
      .mockResolvedValueOnce(datalog);

    const { result } = renderHook(() => useUploadDatalog());

    await act(async () => {
      await expect(result.current.upload(createFile())).rejects.toThrow(
        "Upload failed",
      );
    });

    await act(async () => {
      await expect(result.current.upload(createFile())).resolves.toEqual(
        datalog,
      );
    });

    expect(result.current.error).toBeNull();
    expect(result.current.uploading).toBe(false);
  });

  it("handles non-Error rejection values", async () => {
    mockUploadDatalog.mockRejectedValueOnce("Unexpected failure");

    const { result } = renderHook(() => useUploadDatalog());

    await act(async () => {
      await expect(result.current.upload(createFile())).rejects.toBe(
        "Unexpected failure",
      );
    });

    expect(result.current.error).toBe("Failed to upload datalog");
    expect(result.current.uploading).toBe(false);
  });

  it("prevents overlapping upload requests", async () => {
    const request = createDeferred<Datalog>();

    mockUploadDatalog.mockReturnValueOnce(request.promise);

    const { result } = renderHook(() => useUploadDatalog());

    let firstUpload!: Promise<Datalog>;

    await act(async () => {
      firstUpload = result.current.upload(createFile());

      await expect(result.current.upload(createFile())).rejects.toThrow(
        "An upload request is already in progress.",
      );
    });

    expect(mockUploadDatalog).toHaveBeenCalledTimes(1);
    expect(result.current.uploading).toBe(true);
    expect(result.current.error).toBeNull();

    await act(async () => {
      request.resolve(createDatalog());
      await firstUpload;
    });

    expect(result.current.uploading).toBe(false);
  });
});
