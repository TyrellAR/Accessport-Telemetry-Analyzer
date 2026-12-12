import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TelemetryMetrics } from "../../src/components/metrics/TelemetryMetrics";
import { createMetrics } from "../mocks/fixtures";

describe("TelemetryMetrics", () => {
  it("displays a selection prompt when metrics are unavailable", () => {
    render(<TelemetryMetrics metrics={null} loading={false} error={null} />);

    expect(
      screen.getByText("Select a datalog to view metrics."),
    ).toBeInTheDocument();

    expect(screen.queryByRole("article")).not.toBeInTheDocument();
  });

  it("displays the loading state", () => {
    render(<TelemetryMetrics metrics={null} loading={true} error={null} />);

    expect(screen.getByRole("status")).toHaveTextContent(
      "Loading telemetry metrics...",
    );
  });

  it("displays the metrics error", () => {
    render(
      <TelemetryMetrics
        metrics={null}
        loading={false}
        error="Server unavailable"
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Metrics error: Server unavailable",
    );
  });

  it("renders all four metric cards", () => {
    render(
      <TelemetryMetrics
        metrics={createMetrics()}
        loading={false}
        error={null}
      />,
    );

    expect(screen.getAllByRole("article")).toHaveLength(4);

    for (const title of [
      "Engine RPM",
      "Boost Pressure",
      "Air-Fuel Ratio",
      "Coolant Temperature",
    ]) {
      expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
    }
  });

  it("passes the correct measurements and units to each card", () => {
    render(
      <TelemetryMetrics
        metrics={createMetrics()}
        loading={false}
        error={null}
      />,
    );

    const [rpm, boost, afr, coolant] = screen.getAllByRole("article");

    expect(within(rpm).getByText((3000).toLocaleString())).toBeInTheDocument();

    expect(within(rpm).getByText("rpm")).toBeInTheDocument();

    expect(within(boost).getByText("5.00")).toBeInTheDocument();
    expect(within(boost).getByText("psi")).toBeInTheDocument();

    expect(within(afr).getByText("12.50")).toBeInTheDocument();
    expect(within(afr).getByText("AFR")).toBeInTheDocument();

    expect(within(coolant).getByText("190.0")).toBeInTheDocument();
    expect(within(coolant).getByText("°F")).toBeInTheDocument();
  });
});
