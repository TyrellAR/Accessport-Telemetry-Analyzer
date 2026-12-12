import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TelemetryTable } from "../../src/components/telemetry/TelemetryTable";
import { createTelemetrySample } from "../mocks/fixtures";

describe("TelemetryTable", () => {
  it("displays an empty dataset message", () => {
    render(<TelemetryTable samples={[]} />);

    expect(
      screen.getByText("No telemetry samples available."),
    ).toBeInTheDocument();

    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("renders the expected column headings", () => {
    render(<TelemetryTable samples={[createTelemetrySample()]} />);

    for (const heading of [
      "Time (s)",
      "RPM",
      "Boost (psi)",
      "AFR",
      "Oil Temperature (°F)",
    ]) {
      expect(
        screen.getByRole("columnheader", { name: heading }),
      ).toBeInTheDocument();
    }
  });

  it("renders one data row per telemetry sample", () => {
    const samples = [
      createTelemetrySample({ timestamp: 0 }),
      createTelemetrySample({ timestamp: 1 }),
      createTelemetrySample({ timestamp: 2 }),
    ];

    render(<TelemetryTable samples={samples} />);

    expect(screen.getAllByRole("row")).toHaveLength(4);

    expect(screen.getByText("3 samples on this page")).toBeInTheDocument();
  });

  it("formats telemetry values with the correct precision", () => {
    render(
      <TelemetryTable
        samples={[
          createTelemetrySample({
            timestamp: 1.23456,
            rpm: 3500,
            boost: 12.345,
            afr: 11.234,
            oil_temp: 210.24,
          }),
        ]}
      />,
    );

    const row = screen.getAllByRole("row")[1];

    const values = within(row)
      .getAllByRole("cell")
      .map((cell) => cell.textContent);

    expect(values).toEqual(["1.235", "3500", "12.35", "11.23", "210.2"]);
  });

  it("displays N/A for missing sensor values", () => {
    render(
      <TelemetryTable
        samples={[
          createTelemetrySample({
            rpm: null,
            boost: null,
            afr: null,
            oil_temp: null,
          }),
        ]}
      />,
    );

    expect(screen.getAllByText("N/A")).toHaveLength(4);
  });

  it("preserves zero-valued telemetry measurements", () => {
    render(
      <TelemetryTable
        samples={[
          createTelemetrySample({
            timestamp: 0,
            rpm: 0,
            boost: 0,
            afr: 0,
            oil_temp: 0,
          }),
        ]}
      />,
    );

    const row = screen.getAllByRole("row")[1];

    expect(
      within(row)
        .getAllByRole("cell")
        .map((cell) => cell.textContent),
    ).toEqual(["0.000", "0", "0.00", "0.00", "0.0"]);
  });

  it("provides a keyboard-focusable scroll region", () => {
    render(<TelemetryTable samples={[createTelemetrySample()]} />);

    const region = screen.getByRole("region", {
      name: "Scrollable telemetry data table",
    });

    expect(region).toHaveAttribute("tabindex", "0");

    expect(within(region).getByRole("table")).toBeInTheDocument();
  });
});
