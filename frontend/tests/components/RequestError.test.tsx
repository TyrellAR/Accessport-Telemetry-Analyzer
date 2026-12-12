import { describe, expect, it, vi } from "vitest";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { RequestError } from "../../src/components/common/RequestError";

describe("RequestError", () => {
  it("displays the supplied error message", () => {
    render(
      <RequestError message="Failed to load telemetry." onRetry={vi.fn()} />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Failed to load telemetry.",
    );
  });

  it("renders the default retry button", () => {
    render(<RequestError message="Request failed." onRetry={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("calls the retry callback when clicked", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    render(<RequestError message="Request failed." onRetry={onRetry} />);

    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("supports a custom retry button label", () => {
    render(
      <RequestError
        message="Visualization failed."
        onRetry={vi.fn()}
        buttonLabel="Reload application"
      />,
    );

    expect(
      screen.getByRole("button", {
        name: "Reload application",
      }),
    ).toBeInTheDocument();
  });
});
