import { fireEvent, render, screen } from "@testing-library/react";

import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { ComponentProps } from "react";

import { TelemetryVisualization } from "../../src/components/charts/TelemetryVisualization";
import { createTelemetrySample } from "../mocks/fixtures";

import type { TelemetrySample } from "../../src/types/telemetry";
import type { TelemetrySensorConfig } from "../../src/config/telemetrySensors";

vi.mock("../../src/components/charts/TelemetryChart", () => ({
  TelemetryChart: ({
    samples,
    sensor,
  }: {
    samples: TelemetrySample[];
    sensor: TelemetrySensorConfig;
  }) => (
    <div
      data-testid="mock-chart"
      data-sensor={sensor.key}
      data-sample-count={samples.length}
      data-timestamps={samples.map((sample) => sample.timestamp).join(",")}
    />
  ),
}));

const samples = Array.from({ length: 5 }, (_, index) =>
  createTelemetrySample({ timestamp: index }),
);

function renderVisualization(
  overrides: Partial<ComponentProps<typeof TelemetryVisualization>> = {},
) {
  const props = {
    samples,
    loading: false,
    error: null,
    datalogId: 1,
    ...overrides,
  };

  return {
    ...render(<TelemetryVisualization {...props} />),
    user: userEvent.setup(),
    props,
  };
}

describe("TelemetryVisualization", () => {
  it("displays a selection prompt without a datalog", () => {
    renderVisualization({ datalogId: null });

    expect(
      screen.getByText("Select a datalog to view visualization."),
    ).toBeInTheDocument();

    expect(screen.queryByTestId("mock-chart")).not.toBeInTheDocument();
  });

  it("displays the loading state", () => {
    renderVisualization({ loading: true });

    expect(screen.getByRole("status")).toHaveTextContent(
      "Loading chart telemetry...",
    );
  });

  it("displays a chart request error", () => {
    renderVisualization({ error: "Request failed" });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Chart error: Request failed",
    );
  });

  it("displays an empty dataset message", () => {
    renderVisualization({ samples: [] });

    expect(screen.getByRole("status")).toHaveTextContent(
      "No telemetry samples are available.",
    );
  });

  it("defaults to boost and displays the complete sample range", () => {
    renderVisualization();

    expect(
      screen.getByRole("combobox", { name: "Sensor channel" }),
    ).toHaveValue("boost");

    expect(screen.getByTestId("mock-chart")).toHaveAttribute(
      "data-sensor",
      "boost",
    );

    expect(screen.getByTestId("mock-chart")).toHaveAttribute(
      "data-sample-count",
      "5",
    );

    expect(screen.getByText("Displaying 5 of 5 samples")).toBeInTheDocument();

    expect(screen.getByRole("button", { name: "Reset range" })).toBeDisabled();
  });

  it("updates the chart when a different sensor is selected", async () => {
    const { user } = renderVisualization();

    await user.selectOptions(
      screen.getByRole("combobox", { name: "Sensor channel" }),
      "rpm",
    );

    expect(screen.getByTestId("mock-chart")).toHaveAttribute(
      "data-sensor",
      "rpm",
    );
  });

  it("filters the chart samples when the range changes", () => {
    renderVisualization();

    fireEvent.change(screen.getByRole("slider", { name: /start time/i }), {
      target: { value: "1" },
    });

    fireEvent.change(screen.getByRole("slider", { name: /end time/i }), {
      target: { value: "3" },
    });

    expect(screen.getByTestId("mock-chart")).toHaveAttribute(
      "data-timestamps",
      "1,2,3",
    );

    expect(screen.getByText("Displaying 3 of 5 samples")).toBeInTheDocument();
  });

  it("prevents the start index from exceeding the end index", () => {
    renderVisualization();

    fireEvent.change(screen.getByRole("slider", { name: /end time/i }), {
      target: { value: "2" },
    });

    fireEvent.change(screen.getByRole("slider", { name: /start time/i }), {
      target: { value: "4" },
    });

    expect(screen.getByRole("slider", { name: /start time/i })).toHaveValue(
      "2",
    );

    expect(screen.getByTestId("mock-chart")).toHaveAttribute(
      "data-timestamps",
      "2",
    );
  });

  it("prevents the end index from preceding the start index", () => {
    renderVisualization();

    fireEvent.change(screen.getByRole("slider", { name: /start time/i }), {
      target: { value: "3" },
    });

    fireEvent.change(screen.getByRole("slider", { name: /end time/i }), {
      target: { value: "1" },
    });

    expect(screen.getByRole("slider", { name: /end time/i })).toHaveValue("3");

    expect(screen.getByTestId("mock-chart")).toHaveAttribute(
      "data-timestamps",
      "3",
    );
  });

  it("restores the complete range when reset is clicked", async () => {
    const { user } = renderVisualization();

    fireEvent.change(screen.getByRole("slider", { name: /start time/i }), {
      target: { value: "2" },
    });

    await user.click(screen.getByRole("button", { name: "Reset range" }));

    expect(screen.getByTestId("mock-chart")).toHaveAttribute(
      "data-timestamps",
      "0,1,2,3,4",
    );

    expect(screen.getByRole("button", { name: "Reset range" })).toBeDisabled();
  });

  it("resets sensor selection and range when switching datalogs", async () => {
    const { user, rerender, props } = renderVisualization();

    await user.selectOptions(screen.getByRole("combobox"), "rpm");

    fireEvent.change(screen.getByRole("slider", { name: /start time/i }), {
      target: { value: "2" },
    });

    rerender(<TelemetryVisualization {...props} datalogId={2} />);

    expect(screen.getByRole("combobox")).toHaveValue("boost");

    expect(screen.getByTestId("mock-chart")).toHaveAttribute(
      "data-timestamps",
      "0,1,2,3,4",
    );
  });

  it("hides range controls for a single telemetry sample", () => {
    renderVisualization({
      samples: [createTelemetrySample()],
    });

    expect(screen.queryByRole("slider")).not.toBeInTheDocument();

    expect(screen.getByText("Displaying 1 of 1 samples")).toBeInTheDocument();
  });
});
