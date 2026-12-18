// @vitest-environment node

import { describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";

import { ApiError, apiGet, apiPostFile, apiDelete, setAdminToken } from "../../src/api/client";

import { API_URL, server } from "../mocks/server";

function createCSVFile(): File {
  return new File(["Time (sec),RPM\n0,3000\n"], "test.csv", {
    type: "text/csv",
  });
}

describe("apiGet", () => {
  it("returns a successful JSON response", async () => {
    server.use(
      http.get(`${API_URL}/test`, () => {
        return HttpResponse.json({ success: true });
      }),
    );

    const result = await apiGet<{ success: boolean }>("/test");

    expect(result).toEqual({ success: true });
  });

  it("throws an ApiError for an unsuccessful response", async () => {
    server.use(
      http.get(`${API_URL}/test`, () => {
        return new HttpResponse(null, {
          status: 404,
        });
      }),
    );

    await expect(apiGet("/test")).rejects.toMatchObject({
      name: "ApiError",
      status: 404,
      message: "API request failed: 404",
    });
  });

  it("preserves the ApiError class", async () => {
    server.use(
      http.get(`${API_URL}/test`, () => {
        return new HttpResponse(null, {
          status: 500,
        });
      }),
    );

    await expect(apiGet("/test")).rejects.toBeInstanceOf(ApiError);
  });

  it("rejects when the network request fails", async () => {
    server.use(
      http.get(`${API_URL}/test`, () => {
        return HttpResponse.error();
      }),
    );

    await expect(apiGet("/test")).rejects.toThrow();
  });

  it("rejects an aborted request", async () => {
    server.use(
      http.get(`${API_URL}/test`, () => {
        return HttpResponse.json({ success: true });
      }),
    );

    const controller = new AbortController();
    controller.abort();

    await expect(apiGet("/test", controller.signal)).rejects.toMatchObject({
      name: "AbortError",
    });
  });
});

describe("apiPostFile", () => {
  it("uploads a file using multipart form data", async () => {
    server.use(
      http.post(`${API_URL}/upload`, async ({ request }) => {
        const contentType = request.headers.get("content-type");

        expect(contentType).toContain("multipart/form-data");

        const formData = await request.formData();
        const file = formData.get("file");

        expect(file).not.toBeNull();

        if (file === null || typeof file === "string") {
          throw new Error("Expected an uploaded file.");
        }

        expect(file.name).toBe("test.csv");
        expect(file.type).toBe("text/csv");
        expect(await file.text()).toBe("Time (sec),RPM\n0,3000\n");

        return HttpResponse.json({ id: 1 }, { status: 201 });
      }),
    );

    const result = await apiPostFile<{ id: number }>(
      "/upload",
      createCSVFile(),
    );

    expect(result).toEqual({ id: 1 });
  });

  it("uses the backend error detail when available", async () => {
    server.use(
      http.post(`${API_URL}/upload`, () => {
        return HttpResponse.json(
          { detail: "Invalid CSV file." },
          { status: 400 },
        );
      }),
    );

    await expect(apiPostFile("/upload", createCSVFile())).rejects.toMatchObject(
      {
        name: "ApiError",
        status: 400,
        message: "Invalid CSV file.",
      },
    );
  });

  it("uses a fallback message for a non-JSON error", async () => {
    server.use(
      http.post(`${API_URL}/upload`, () => {
        return HttpResponse.text("Bad request", {
          status: 400,
        });
      }),
    );

    await expect(apiPostFile("/upload", createCSVFile())).rejects.toMatchObject(
      {
        status: 400,
        message: "File upload failed: 400",
      },
    );
  });

  it("uses a fallback for non-string error details", async () => {
    server.use(
      http.post(`${API_URL}/upload`, () => {
        return HttpResponse.json(
          { detail: [{ msg: "Invalid field" }] },
          { status: 422 },
        );
      }),
    );

    await expect(apiPostFile("/upload", createCSVFile())).rejects.toMatchObject(
      {
        status: 422,
        message: "File upload failed: 422",
      },
    );
  });

  it.each([502, 503])(
    "returns a friendly message for HTTP %i",
    async (status) => {
      server.use(
        http.post(`${API_URL}/upload`, () => {
          return new HttpResponse(null, { status });
        }),
      );

      await expect(
        apiPostFile("/upload", createCSVFile()),
      ).rejects.toMatchObject({
        status,
        message:
          "The server is temporarily unavailable. Please try again later.",
      });
    },
  );
});

describe("apiDelete", () => {
  it("handles a successful empty response", async () => {
    server.use(
      http.delete(`${API_URL}/test`, () => {
        return new HttpResponse(null, {
          status: 204,
        });
      }),
    );

    await expect(apiDelete("/test")).resolves.toBeUndefined();
  });

  it("handles a successful JSON response", async () => {
    server.use(
      http.delete(`${API_URL}/test`, () => {
        return HttpResponse.json({ deleted: true });
      }),
    );

    await expect(apiDelete("/test")).resolves.toBeUndefined();
  });

  it("preserves backend deletion error details", async () => {
    server.use(
      http.delete(`${API_URL}/test`, () => {
        return HttpResponse.json(
          { detail: "Datalog not found." },
          { status: 404 },
        );
      }),
    );

    await expect(apiDelete("/test")).rejects.toMatchObject({
      name: "ApiError",
      status: 404,
      message: "Datalog not found.",
    });
  });

  it("uses a fallback for non-JSON deletion errors", async () => {
    server.use(
      http.delete(`${API_URL}/test`, () => {
        return HttpResponse.text("Server error", {
          status: 500,
        });
      }),
    );

    await expect(apiDelete("/test")).rejects.toMatchObject({
      status: 500,
      message: "Delete request failed: 500",
    });
  });

  it("uses a fallback for non-string deletion details", async () => {
    server.use(
      http.delete(`${API_URL}/test`, () => {
        return HttpResponse.json({ detail: null }, { status: 400 });
      }),
    );

    await expect(apiDelete("/test")).rejects.toMatchObject({
      status: 400,
      message: "Delete request failed: 400",
    });
  });
});

describe("Administrative authorization", () => {
  it("sends the administrative token and clears it after exit", async () => {
    const token = "test-admin-token";
    const authorizationHeaders: (string | null)[] = [];

    vi.stubGlobal("window", {
      location: {
        origin: new URL(API_URL).origin,
      },
    });

    server.use(
      http.get(`${API_URL}/test`, ({ request }) => {
        authorizationHeaders.push(request.headers.get("Authorization"));

        return HttpResponse.json({ success: true });
      }),
    );

    try {
      setAdminToken(token);
      await apiGet("/test");

      setAdminToken(null);
      await apiGet("/test");

      expect(authorizationHeaders).toEqual([`Bearer ${token}`, null]);
    } finally {
      setAdminToken(null);
      vi.unstubAllGlobals();
    }
  });

  it("rejects sending administrative tokens across origins", async () => {
    vi.stubGlobal("window", {
      location: {
        origin: "https://untrusted.example",
      },
    });

    try {
      setAdminToken("test-admin-token");

      await expect(apiGet("/test")).rejects.toThrow(
        "Administrative requests must be same-origin.",
      );
    } finally {
      setAdminToken(null);
      vi.unstubAllGlobals();
    }
  });
});
