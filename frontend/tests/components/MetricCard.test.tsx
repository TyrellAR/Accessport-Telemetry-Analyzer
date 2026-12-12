import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { MetricCard } from "../../src/components/metrics/MetricCard";

describe("MetricCard", () => {
  it("renders the metric title, unit, and statistics", () => {
    render(
      <MetricCard
        title="Boost Pressure"
        unit="psi"
        statistics={{
          minimum: -10,
          maximum: 20,
          average: 5,
        }}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Boost Pressure" }),
    ).toBeInTheDocument();

    expect(screen.getByText("psi")).toBeInTheDocument();
    expect(screen.getByText("Average")).toBeInTheDocument();
    expect(screen.getByText("Minimum")).toBeInTheDocument();
    expect(screen.getByText("Maximum")).toBeInTheDocument();

    expect(screen.getByText("-10.00")).toBeInTheDocument();
    expect(screen.getByText("20.00")).toBeInTheDocument();
    expect(screen.getByText("5.00")).toBeInTheDocument();
  });

  it("uses the configured numeric precision", () => {
    render(
      <MetricCard
        title="Coolant Temperature"
        unit="°F"
        precision={1}
        statistics={{
          minimum: 175.24,
          maximum: 205.46,
          average: 190.34,
        }}
      />,
    );

    expect(screen.getByText("175.2")).toBeInTheDocument();
    expect(screen.getByText("205.5")).toBeInTheDocument();
    expect(screen.getByText("190.3")).toBeInTheDocument();
  });

  it("formats integer metrics using zero decimal places", () => {
    render(
      <MetricCard
        title="Engine RPM"
        unit="rpm"
        precision={0}
        statistics={{
          minimum: 750,
          maximum: 6500,
          average: 3000,
        }}
      />,
    );

    expect(screen.getByText("750")).toBeInTheDocument();

    expect(screen.getByText((6500).toLocaleString())).toBeInTheDocument();

    expect(screen.getByText((3000).toLocaleString())).toBeInTheDocument();
  });

  it("displays placeholders for missing statistics", () => {
    render(
      <MetricCard
        title="Boost Pressure"
        unit="psi"
        statistics={{
          minimum: null,
          maximum: null,
          average: null,
        }}
      />,
    );

    expect(screen.getAllByText("—")).toHaveLength(3);
  });

  it("displays placeholders for non-finite statistics", () => {
    render(
      <MetricCard
        title="Boost Pressure"
        unit="psi"
        statistics={{
          minimum: Number.NEGATIVE_INFINITY,
          maximum: Number.POSITIVE_INFINITY,
          average: Number.NaN,
        }}
      />,
    );

    expect(screen.getAllByText("—")).toHaveLength(3);
  });

  it("preserves zero as a valid measurement", () => {
    render(
      <MetricCard
        title="Boost Pressure"
        unit="psi"
        statistics={{
          minimum: 0,
          maximum: 10,
          average: 5,
        }}
      />,
    );

    expect(screen.getByText("0.00")).toBeInTheDocument();
  });
});
