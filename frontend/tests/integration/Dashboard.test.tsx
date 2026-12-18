import { StrictMode } from "react";

import { act, render, screen, within } from "@testing-library/react";

import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";

import App from "../../src/App";

import { API_URL, server } from "../mocks/server";
import { createDashboardHandlers } from "../mocks/dashboardHandlers";
import { createDeferred } from "../mocks/deferred";

import { createTelemetryPage, createMetrics } from "../mocks/fixtures";

import type { Datalog } from "../../src/types/datalog";
import Dashboard from "../../src/pages/Dashboard";

vi.mock("../../src/components/charts/TelemetryChart", () => ({
  TelemetryChart: () => <div data-testid="integration-chart" />,
}));

function renderDashboard(initialDatalogs?: Datalog[]) {
  const backend = createDashboardHandlers(initialDatalogs);

  server.use(...backend.handlers);

  return {
    ...render(<App />),
    ...backend,
    user: userEvent.setup(),
  };
}

async function selectFirstDatalog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(
    await screen.findByRole("button", {
      name: /first\.csv/i,
    }),
  );

  await screen.findByRole("table");
}

describe("Dashboard integration", () => {
  it("hides administrative controls in public mode", async () => {
    const backend = createDashboardHandlers();

    server.use(...backend.handlers);

    render(<Dashboard isAdmin={false} />);

    const user = userEvent.setup();

    expect(
      await screen.findByRole("button", {
        name: /first\.csv/i,
      }),
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("button", { name: "Upload CSV" }),
    ).not.toBeInTheDocument();

    await selectFirstDatalog(user);

    expect(
      screen.queryByRole("button", { name: /delete/i }),
    ).not.toBeInTheDocument();

    expect(
      await screen.findByRole("heading", {
        name: "Engine RPM",
      }),
    ).toBeInTheDocument();

    expect(await screen.findByTestId("integration-chart")).toBeInTheDocument();

    expect(screen.getByRole("table")).toBeInTheDocument();
  });

  it("displays the public empty dataset message", async () => {
    const backend = createDashboardHandlers([]);

    server.use(...backend.handlers);

    render(<Dashboard isAdmin={false} />);

    expect(
      await screen.findByText(
        "No demonstration datalogs are currently available.",
      ),
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("button", { name: "Upload CSV" }),
    ).not.toBeInTheDocument();
  });

  it("loads the application and available datalogs", async () => {
    const { requests } = renderDashboard();

    expect(
      screen.getByRole("heading", {
        name: "Accessport Telemetry Analyzer",
      }),
    ).toBeInTheDocument();

    expect(
      await screen.findByRole("button", {
        name: /first\.csv/i,
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: /second\.csv/i,
      }),
    ).toBeInTheDocument();

    expect(requests.list).toBe(1);
    expect(requests.telemetry).toHaveLength(0);
    expect(requests.metrics).toBe(0);
  });

  it("displays an empty datalog list", async () => {
    renderDashboard([]);

    expect(
      await screen.findByText("No datalogs uploaded yet."),
    ).toBeInTheDocument();

    expect(screen.getByRole("button", { name: "Upload CSV" })).toBeDisabled();
  });

  it("loads telemetry, metrics, and chart data after selection", async () => {
    const { user, requests } = renderDashboard();

    await selectFirstDatalog(user);

    expect(screen.getByText("Filename: first.csv")).toBeInTheDocument();

    expect(
      await screen.findByRole("heading", {
        name: "Engine RPM",
      }),
    ).toBeInTheDocument();

    expect(
      await screen.findByText("Displaying 250 of 250 samples"),
    ).toBeInTheDocument();

    expect(
      screen.getByText("Showing 1-100 of 250 samples"),
    ).toBeInTheDocument();

    expect(requests.telemetry).toEqual(
      expect.arrayContaining([
        { id: 1, limit: 100, offset: 0 },
        { id: 1, limit: 1000, offset: 0 },
      ]),
    );

    expect(requests.metrics).toBe(1);
  });

  it("changes telemetry pages without refetching metrics or charts", async () => {
    const { user, requests } = renderDashboard();

    await selectFirstDatalog(user);

    await screen.findByTestId("integration-chart");

    await screen.findByRole("heading", {
      name: "Engine RPM",
    });

    const chartRequestCount = requests.telemetry.filter(
      (request) => request.limit === 1000,
    ).length;

    await user.click(screen.getByRole("button", { name: "Next" }));

    expect(
      await screen.findByText("Showing 101-200 of 250 samples"),
    ).toBeInTheDocument();

    expect(requests.telemetry).toContainEqual({
      id: 1,
      limit: 100,
      offset: 100,
    });

    expect(requests.metrics).toBe(1);

    expect(
      requests.telemetry.filter((request) => request.limit === 1000),
    ).toHaveLength(chartRequestCount);
  });

  it("resets pagination when the page size changes", async () => {
    const { user, requests } = renderDashboard();

    await selectFirstDatalog(user);

    await user.click(screen.getByRole("button", { name: "Next" }));

    await screen.findByText("Showing 101-200 of 250 samples");

    await user.selectOptions(
      screen.getByRole("combobox", {
        name: /rows per page/i,
      }),
      "50",
    );

    expect(
      await screen.findByText("Showing 1-50 of 250 samples"),
    ).toBeInTheDocument();

    expect(requests.telemetry).toContainEqual({
      id: 1,
      limit: 50,
      offset: 0,
    });
  });

  it("resets the offset when switching datalogs", async () => {
    const { user } = renderDashboard();

    await selectFirstDatalog(user);

    await user.click(screen.getByRole("button", { name: "Next" }));

    await screen.findByText("Showing 101-200 of 250 samples");

    await user.click(
      screen.getByRole("button", {
        name: /second\.csv/i,
      }),
    );

    expect(
      await screen.findByText("Showing 1-50 of 50 samples"),
    ).toBeInTheDocument();

    expect(screen.getByText("Filename: second.csv")).toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: /second\.csv/i,
      }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("does not refetch when the selected datalog is clicked again", async () => {
    const { user, requests } = renderDashboard();

    await selectFirstDatalog(user);
    await screen.findByTestId("integration-chart");

    await screen.findByRole("heading", {
      name: "Engine RPM",
    });

    const requestCount = requests.telemetry.length;
    const metricsCount = requests.metrics;

    await user.click(
      screen.getByRole("button", {
        name: /first\.csv/i,
      }),
    );

    expect(requests.telemetry).toHaveLength(requestCount);
    expect(requests.metrics).toBe(metricsCount);
  });

  it("deletes the selected datalog and clears its telemetry", async () => {
    const { user, requests } = renderDashboard();

    vi.spyOn(window, "confirm").mockReturnValue(true);

    await selectFirstDatalog(user);

    await user.click(screen.getByRole("button", { name: "Delete datalog" }));

    expect(
      await screen.findByText('Successfully deleted "first.csv".'),
    ).toBeInTheDocument();

    await screen.findByRole("button", {
      name: /second\.csv/i,
    });

    expect(
      screen.queryByRole("button", {
        name: /first\.csv/i,
      }),
    ).not.toBeInTheDocument();

    expect(screen.queryByRole("table")).not.toBeInTheDocument();

    expect(
      screen.getByText("Select a datalog to view its details."),
    ).toBeInTheDocument();

    expect(requests.delete).toBe(1);
    expect(requests.list).toBe(2);
  });

  it("does not delete a datalog when confirmation is cancelled", async () => {
    const { user, requests } = renderDashboard();

    vi.spyOn(window, "confirm").mockReturnValue(false);

    await selectFirstDatalog(user);

    await user.click(screen.getByRole("button", { name: "Delete datalog" }));

    expect(requests.delete).toBe(0);

    expect(screen.getByText("Filename: first.csv")).toBeInTheDocument();
  });

  it("preserves the selection when deletion fails", async () => {
    const { user } = renderDashboard();

    vi.spyOn(window, "confirm").mockReturnValue(true);
    vi.spyOn(console, "error").mockImplementation(() => {});

    server.use(
      http.delete(`${API_URL}/logs/:id`, () =>
        HttpResponse.json({ detail: "Deletion failed" }, { status: 500 }),
      ),
    );

    await selectFirstDatalog(user);

    await user.click(screen.getByRole("button", { name: "Delete datalog" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Delete error: Deletion failed",
    );

    expect(screen.getByText("Filename: first.csv")).toBeInTheDocument();

    expect(screen.getByRole("table")).toBeInTheDocument();
  });

  it("recovers from a failed datalog list request", async () => {
    const { user } = renderDashboard();

    server.use(
      http.get(
        `${API_URL}/logs`,
        () => new HttpResponse(null, { status: 503 }),
        { once: true },
      ),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Datalog error:",
    );

    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(
      await screen.findByRole("button", {
        name: /first\.csv/i,
      }),
    ).toBeInTheDocument();
  });

  it("retries a failed telemetry request independently", async () => {
    const { user } = renderDashboard();

    let failed = false;

    server.use(
      http.get(`${API_URL}/logs/:id/telemetry`, ({ request }) => {
        const url = new URL(request.url);

        const limit = Number(url.searchParams.get("limit"));

        const offset = Number(url.searchParams.get("offset"));

        if (limit === 100 && !failed) {
          failed = true;

          return new HttpResponse(null, { status: 503 });
        }

        return HttpResponse.json(createTelemetryPage(250, limit, offset));
      }),
    );

    await user.click(
      await screen.findByRole("button", {
        name: /first\.csv/i,
      }),
    );

    const region = screen.getByRole("region", {
      name: "Telemetry Data",
    });

    expect(await within(region).findByRole("alert")).toHaveTextContent(
      "Telemetry error:",
    );

    expect(
      await screen.findByRole("heading", {
        name: "Engine RPM",
      }),
    ).toBeInTheDocument();

    await user.click(within(region).getByRole("button", { name: "Retry" }));

    expect(await within(region).findByRole("table")).toBeInTheDocument();
  });

  it("retries a failed metrics request independently", async () => {
    const { user } = renderDashboard();

    server.use(
      http.get(
        `${API_URL}/logs/:id/metrics`,
        () => new HttpResponse(null, { status: 503 }),
        { once: true },
      ),
    );

    await selectFirstDatalog(user);

    const region = screen.getByRole("region", {
      name: "Telemetry Metrics",
    });

    expect(await within(region).findByRole("alert")).toHaveTextContent(
      "Metrics error:",
    );

    await user.click(within(region).getByRole("button", { name: "Retry" }));

    expect(
      await within(region).findByRole("heading", {
        name: "Engine RPM",
      }),
    ).toBeInTheDocument();
  });

  it("loads successfully under React StrictMode", async () => {
    const backend = createDashboardHandlers();

    server.use(...backend.handlers);

    render(
      <StrictMode>
        <App />
      </StrictMode>,
    );

    expect(
      await screen.findByRole("button", {
        name: /first\.csv/i,
      }),
    ).toBeInTheDocument();

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("ignores an outdated telemetry response after switching datalogs", async () => {
    const { user } = renderDashboard();

    const gate = createDeferred<void>();
    const started = createDeferred<void>();
    const finished = createDeferred<void>();

    server.use(
      http.get(`${API_URL}/logs/:id/telemetry`, async ({ params, request }) => {
        const id = Number(params.id);

        const url = new URL(request.url);

        const limit = Number(url.searchParams.get("limit"));

        const offset = Number(url.searchParams.get("offset"));

        if (id === 1 && limit === 100) {
          started.resolve(undefined);

          await gate.promise;

          finished.resolve(undefined);
        }

        return HttpResponse.json(
          createTelemetryPage(id === 1 ? 250 : 50, limit, offset),
        );
      }),
    );

    try {
      await user.click(
        await screen.findByRole("button", {
          name: /first\.csv/i,
        }),
      );

      await started.promise;

      await user.click(
        screen.getByRole("button", {
          name: /second\.csv/i,
        }),
      );

      expect(
        await screen.findByText("Showing 1-50 of 50 samples"),
      ).toBeInTheDocument();
    } finally {
      await act(async () => {
        gate.resolve(undefined);
        await finished.promise;
      });
    }

    expect(screen.getByText("Showing 1-50 of 50 samples")).toBeInTheDocument();

    expect(screen.getByText("Filename: second.csv")).toBeInTheDocument();
  });

  it("renders an empty telemetry dataset without crashing", async () => {
    const { user } = renderDashboard();

    server.use(
      http.get(`${API_URL}/logs/:id/telemetry`, ({ request }) => {
        const url = new URL(request.url);

        return HttpResponse.json(
          createTelemetryPage(
            0,
            Number(url.searchParams.get("limit")),
            Number(url.searchParams.get("offset")),
          ),
        );
      }),

      http.get(`${API_URL}/logs/:id/metrics`, () => {
        const empty = {
          minimum: null,
          maximum: null,
          average: null,
        };

        return HttpResponse.json({
          ...createMetrics(),
          rpm: empty,
          boost: empty,
          afr: empty,
          coolant_temp: empty,
        });
      }),
    );

    await user.click(
      await screen.findByRole("button", {
        name: /first\.csv/i,
      }),
    );

    expect(
      await screen.findByText(
        "No telemetry samples are available for this datalog.",
      ),
    ).toBeInTheDocument();

    expect(
      await screen.findByText("No telemetry samples are available."),
    ).toBeInTheDocument();

    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});
