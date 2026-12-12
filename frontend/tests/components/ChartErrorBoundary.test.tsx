import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ChartErrorBoundary } from "../../src/components/common/ChartErrorBoundary";

function BrokenChart(): never {
  throw new Error("Chart rendering failed");
}

describe("ChartErrorBoundary", () => {
  it("renders its children when no error occurs", () => {
    render(
      <ChartErrorBoundary>
        <p>Visualization loaded</p>
      </ChartErrorBoundary>,
    );

    expect(screen.getByText("Visualization loaded")).toBeInTheDocument();

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("displays a recovery interface when a child throws", () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      render(
        <ChartErrorBoundary>
          <BrokenChart />
        </ChartErrorBoundary>,
      );

      expect(screen.getByRole("alert")).toHaveTextContent(
        "The visualization could not be loaded.",
      );

      expect(
        screen.getByRole("button", {
          name: "Reload application",
        }),
      ).toBeInTheDocument();

      expect(consoleSpy).toHaveBeenCalledWith(
        "Visualization error:",
        expect.any(Error),
        expect.any(Object),
      );
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it("isolates rendering failures from surrounding content", () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      render(
        <>
          <h1>Telemetry Dashboard</h1>

          <ChartErrorBoundary>
            <BrokenChart />
          </ChartErrorBoundary>

          <button type="button">Upload datalog</button>
        </>,
      );

      expect(
        screen.getByRole("heading", {
          name: "Telemetry Dashboard",
        }),
      ).toBeInTheDocument();

      expect(
        screen.getByRole("button", {
          name: "Upload datalog",
        }),
      ).toBeEnabled();

      expect(screen.getByRole("alert")).toBeInTheDocument();
    } finally {
      consoleSpy.mockRestore();
    }
  });
});
