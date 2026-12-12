// @vitest-environment node

import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";

import {
  getDatalogs,
  getDatalogById,
  getDatalogTelemetry,
  getDatalogMetrics,
  getAllDatalogTelemetry,
  uploadDatalog,
  deleteDatalog,
} from "../../src/api/datalogs";

import { API_URL, server } from "../mocks/server";

import {
  createDatalog,
  createMetrics,
  createTelemetryPage,
} from "../mocks/fixtures";

describe("Datalog API", () => {
  it("retrieves the datalog collection", async () => {
    const datalogs = [
      createDatalog(),
      createDatalog({
        id: 2,
        filename: "second.csv",
      }),
    ];

    server.use(
      http.get(`${API_URL}/logs`, () => {
        return HttpResponse.json(datalogs);
      }),
    );

    await expect(getDatalogs()).resolves.toEqual(datalogs);
  });

  it("supports an empty datalog collection", async () => {
    server.use(
      http.get(`${API_URL}/logs`, () => {
        return HttpResponse.json([]);
      }),
    );

    await expect(getDatalogs()).resolves.toEqual([]);
  });

  it("retrieves a datalog by ID", async () => {
    const datalog = createDatalog({ id: 42 });

    server.use(
      http.get(`${API_URL}/logs/42`, () => {
        return HttpResponse.json(datalog);
      }),
    );

    await expect(getDatalogById(42)).resolves.toEqual(datalog);
  });

  it("propagates a missing datalog error", async () => {
    server.use(
      http.get(`${API_URL}/logs/999`, () => {
        return new HttpResponse(null, {
          status: 404,
        });
      }),
    );

    await expect(getDatalogById(999)).rejects.toMatchObject({
      status: 404,
    });
  });

  it("uses default telemetry pagination parameters", async () => {
    const page = createTelemetryPage(250);

    server.use(
      http.get(`${API_URL}/logs/1/telemetry`, ({ request }) => {
        const url = new URL(request.url);

        expect(url.searchParams.get("limit")).toBe("100");

        expect(url.searchParams.get("offset")).toBe("0");

        return HttpResponse.json(page);
      }),
    );

    await expect(getDatalogTelemetry(1)).resolves.toEqual(page);
  });

  it("uses explicitly supplied pagination parameters", async () => {
    const page = createTelemetryPage(250, 50, 100);

    server.use(
      http.get(`${API_URL}/logs/1/telemetry`, ({ request }) => {
        const url = new URL(request.url);

        expect(url.searchParams.get("limit")).toBe("50");

        expect(url.searchParams.get("offset")).toBe("100");

        return HttpResponse.json(page);
      }),
    );

    await expect(getDatalogTelemetry(1, 50, 100)).resolves.toEqual(page);
  });

  it("retrieves aggregate metrics", async () => {
    const metrics = createMetrics();

    server.use(
      http.get(`${API_URL}/logs/1/metrics`, () => {
        return HttpResponse.json(metrics);
      }),
    );

    await expect(getDatalogMetrics(1)).resolves.toEqual(metrics);
  });

  it("uploads a datalog to the correct endpoint", async () => {
    const datalog = createDatalog();

    server.use(
      http.post(`${API_URL}/logs/upload`, () => {
        return HttpResponse.json(datalog);
      }),
    );

    const file = new File(["Time (sec),RPM\n0,3000"], "datalog57.csv", {
      type: "text/csv",
    });

    await expect(uploadDatalog(file)).resolves.toEqual(datalog);
  });

  it("deletes a datalog using the correct ID", async () => {
    server.use(
      http.delete(`${API_URL}/logs/42`, () => {
        return new HttpResponse(null, {
          status: 204,
        });
      }),
    );

    await expect(deleteDatalog(42)).resolves.toBeUndefined();
  });
});

describe("getAllDatalogTelemetry", () => {
  it.each([
    [0, 1],
    [1, 1],
    [1000, 1],
    [1001, 2],
    [2500, 3],
    [20000, 20],
  ])(
    "retrieves %i samples using %i requests",
    async (total, expectedRequests) => {
      const offsets: number[] = [];

      server.use(
        http.get(`${API_URL}/logs/1/telemetry`, ({ request }) => {
          const url = new URL(request.url);

          const limit = Number(url.searchParams.get("limit"));

          const offset = Number(url.searchParams.get("offset"));

          expect(limit).toBe(1000);

          offsets.push(offset);

          return HttpResponse.json(createTelemetryPage(total, limit, offset));
        }),
      );

      const samples = await getAllDatalogTelemetry(1);

      expect(samples).toHaveLength(total);

      expect(offsets).toEqual(
        Array.from({ length: expectedRequests }, (_, index) => index * 1000),
      );

      expect(samples.map((sample) => sample.timestamp)).toEqual(
        Array.from({ length: total }, (_, index) => index / 10),
      );
    },
  );

  it("rejects datalogs exceeding the chart sample limit", async () => {
    let requests = 0;

    server.use(
      http.get(`${API_URL}/logs/1/telemetry`, () => {
        requests++;

        return HttpResponse.json(createTelemetryPage(20001, 1000, 0));
      }),
    );

    await expect(getAllDatalogTelemetry(1)).rejects.toThrow(
      "Chart visualization currently supports up to",
    );

    expect(requests).toBe(1);
  });

  it.each([-1, 1.5, Number.MAX_SAFE_INTEGER + 1])(
    "rejects an invalid sample count of %s",
    async (total) => {
      server.use(
        http.get(`${API_URL}/logs/1/telemetry`, () => {
          return HttpResponse.json({
            ...createTelemetryPage(0, 1000, 0),
            total,
          });
        }),
      );

      await expect(getAllDatalogTelemetry(1)).rejects.toThrow(
        "Invalid telemetry sample count.",
      );
    },
  );

  it.each([{ offset: 1 }, { limit: 500 }, { samples: [] }])(
    "rejects invalid initial page metadata or samples: %j",
    async (overrides) => {
      server.use(
        http.get(`${API_URL}/logs/1/telemetry`, () => {
          return HttpResponse.json({
            ...createTelemetryPage(10, 1000, 0),
            ...overrides,
          });
        }),
      );

      await expect(getAllDatalogTelemetry(1)).rejects.toThrow(
        "Invalid initial telemetry page.",
      );
    },
  );

  it.each([{ total: 1501 }, { offset: 999 }, { limit: 500 }, { samples: [] }])(
    "rejects an inconsistent subsequent page: %j",
    async (overrides) => {
      server.use(
        http.get(`${API_URL}/logs/1/telemetry`, ({ request }) => {
          const url = new URL(request.url);

          const offset = Number(url.searchParams.get("offset"));

          const page = createTelemetryPage(1500, 1000, offset);

          return HttpResponse.json(
            offset === 0 ? page : { ...page, ...overrides },
          );
        }),
      );

      await expect(getAllDatalogTelemetry(1)).rejects.toThrow(
        "Telemetry data changed or an incomplete page was received.",
      );
    },
  );

  it("propagates a failure during subsequent retrieval", async () => {
    server.use(
      http.get(`${API_URL}/logs/1/telemetry`, ({ request }) => {
        const url = new URL(request.url);

        const offset = Number(url.searchParams.get("offset"));

        if (offset > 0) {
          return new HttpResponse(null, {
            status: 503,
          });
        }

        return HttpResponse.json(createTelemetryPage(1500, 1000, 0));
      }),
    );

    await expect(getAllDatalogTelemetry(1)).rejects.toMatchObject({
      status: 503,
    });
  });

  it("does not request telemetry when already aborted", async () => {
    let requests = 0;

    server.use(
      http.get(`${API_URL}/logs/1/telemetry`, () => {
        requests++;

        return HttpResponse.json(createTelemetryPage(1500, 1000, 0));
      }),
    );

    const controller = new AbortController();
    controller.abort();

    await expect(
      getAllDatalogTelemetry(1, controller.signal),
    ).rejects.toMatchObject({
      name: "AbortError",
    });

    expect(requests).toBe(0);
  });

  it("stops retrieval when an active request is aborted", async () => {
    const controller = new AbortController();
    const offsets: number[] = [];

    server.use(
      http.get(`${API_URL}/logs/1/telemetry`, ({ request }) => {
        const url = new URL(request.url);

        const offset = Number(url.searchParams.get("offset"));

        offsets.push(offset);

        if (offset === 1000) {
          controller.abort();
        }

        return HttpResponse.json(createTelemetryPage(3000, 1000, offset));
      }),
    );

    await expect(
      getAllDatalogTelemetry(1, controller.signal),
    ).rejects.toMatchObject({
      name: "AbortError",
    });

    expect(offsets).toEqual([0, 1000]);
  });
});
