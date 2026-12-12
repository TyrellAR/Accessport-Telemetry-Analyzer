import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { ReactNode } from "react";

import { TelemetryChart } from "../../src/components/charts/TelemetryChart";
import { TELEMETRY_SENSORS } from "../../src/config/telemetrySensors";
import { createTelemetrySample } from "../mocks/fixtures";

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),

  LineChart: ({ children }: { children: ReactNode }) => <div>{children}</div>,

  CartesianGrid: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,

  Line: ({
    dataKey,
    dot,
    connectNulls,
    isAnimationActive,
  }: {
    dataKey: string;
    dot: boolean;
    connectNulls: boolean;
    isAnimationActive: boolean;
  }) => (
    <div
      data-testid="chart-line"
      data-key={dataKey}
      data-dot={String(dot)}
      data-connect-nulls={String(connectNulls)}
      data-animation={String(isAnimationActive)}
    />
  ),
}));

const sensor = TELEMETRY_SENSORS.find((item) => item.key === "boost")!;

describe("TelemetryChart", () => {
  it("displays a message when the sample range is empty", () => {
    render(<TelemetryChart samples={[]} sensor={sensor} />);

    expect(screen.getByRole("status")).toHaveTextContent(
      "No telemetry samples are available in this range.",
    );
  });

  it("displays a message when the selected sensor has no data", () => {
    render(
      <TelemetryChart
        samples={[
          createTelemetrySample({ boost: null }),
          createTelemetrySample({ boost: null }),
        ]}
        sensor={sensor}
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      `No ${sensor.label.toLowerCase()} data is available in this range.`,
    );
  });

  it("rejects non-finite sensor measurements as unavailable", () => {
    render(
      <TelemetryChart
        samples={[
          createTelemetrySample({ boost: Number.NaN }),
          createTelemetrySample({
            boost: Number.POSITIVE_INFINITY,
          }),
        ]}
        sensor={sensor}
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      `No ${sensor.label.toLowerCase()} data is available in this range.`,
    );
  });

  it("renders an accessible chart for valid sensor measurements", () => {
    render(
      <TelemetryChart
        samples={[createTelemetrySample({ boost: 0 })]}
        sensor={sensor}
      />,
    );

    expect(
      screen.getByRole("group", {
        name: `${sensor.label} over time`,
      }),
    ).toBeInTheDocument();

    expect(screen.getByTestId("chart-line")).toHaveAttribute(
      "data-key",
      "boost",
    );
  });

  it("enables a visible dot for a single valid measurement", () => {
    render(
      <TelemetryChart
        samples={[
          createTelemetrySample({ boost: null }),
          createTelemetrySample({ boost: 12.3 }),
        ]}
        sensor={sensor}
      />,
    );

    expect(screen.getByTestId("chart-line")).toHaveAttribute(
      "data-dot",
      "true",
    );
  });

  it("preserves gaps and disables animation for multiple measurements", () => {
    render(
      <TelemetryChart
        samples={[
          createTelemetrySample({
            timestamp: 0,
            boost: 10,
          }),
          createTelemetrySample({
            timestamp: 1,
            boost: null,
          }),
          createTelemetrySample({
            timestamp: 2,
            boost: 15,
          }),
        ]}
        sensor={sensor}
      />,
    );

    const line = screen.getByTestId("chart-line");

    expect(line).toHaveAttribute("data-dot", "false");
    expect(line).toHaveAttribute("data-connect-nulls", "false");
    expect(line).toHaveAttribute("data-animation", "false");
  });
});
