import { http, HttpResponse } from "msw";

import { API_URL } from "./server";

import { createDatalog, createMetrics, createTelemetryPage } from "./fixtures";

import type { Datalog } from "../../src/types/datalog";

export function createDashboardHandlers(
  initialDatalogs: Datalog[] = [
    createDatalog({
      id: 1,
      filename: "first.csv",
    }),
    createDatalog({
      id: 2,
      filename: "second.csv",
    }),
  ],
) {
  let datalogs = [...initialDatalogs];

  let nextId = Math.max(0, ...datalogs.map((datalog) => datalog.id)) + 1;

  const requests = {
    list: 0,
    upload: 0,
    delete: 0,
    metrics: 0,
    telemetry: [] as {
      id: number;
      limit: number;
      offset: number;
    }[],
  };

  const handlers = [
    http.get(`${API_URL}/logs`, () => {
      requests.list++;

      return HttpResponse.json(datalogs);
    }),

    http.get(`${API_URL}/logs/:id/telemetry`, ({ params, request }) => {
      const id = Number(params.id);

      if (!datalogs.some((datalog) => datalog.id === id)) {
        return HttpResponse.json(
          { detail: "Datalog not found" },
          { status: 404 },
        );
      }

      const url = new URL(request.url);

      const limit = Number(url.searchParams.get("limit") ?? 100);

      const offset = Number(url.searchParams.get("offset") ?? 0);

      requests.telemetry.push({ id, limit, offset });

      const total = id === 2 ? 50 : 250;

      return HttpResponse.json(createTelemetryPage(total, limit, offset));
    }),

    http.get(`${API_URL}/logs/:id/metrics`, ({ params }) => {
      requests.metrics++;

      const id = Number(params.id);

      if (!datalogs.some((datalog) => datalog.id === id)) {
        return HttpResponse.json(
          { detail: "Datalog not found" },
          { status: 404 },
        );
      }

      return HttpResponse.json(createMetrics());
    }),

    http.post(`${API_URL}/logs/upload`, async ({ request }) => {
      requests.upload++;

      const formData = await request.formData();
      const file = formData.get("file");

      console.log("Multipart diagnostic:", {
        type: typeof file,
        constructor: file?.constructor.name,
        value:
          typeof file === "string"
            ? file
            : {
                name: file?.name,
                size: file?.size,
                type: file?.type,
              },
      });

      if (
        file === null ||
        typeof file === "string" ||
        !file.name.endsWith(".csv")
      ) {
        return HttpResponse.json(
          { detail: "Invalid CSV file" },
          { status: 400 },
        );
      }

      const datalog = createDatalog({
        id: nextId++,
        filename: file.name,
      });

      datalogs.push(datalog);

      return HttpResponse.json(datalog, { status: 201 });
    }),

    http.delete(`${API_URL}/logs/:id`, ({ params }) => {
      requests.delete++;

      const id = Number(params.id);

      if (!datalogs.some((datalog) => datalog.id === id)) {
        return HttpResponse.json(
          { detail: "Datalog not found" },
          { status: 404 },
        );
      }

      datalogs = datalogs.filter((datalog) => datalog.id !== id);

      return new HttpResponse(null, { status: 204 });
    }),
  ];

  return {
    handlers,
    requests,
    getDatalogs: () => [...datalogs],
  };
}
