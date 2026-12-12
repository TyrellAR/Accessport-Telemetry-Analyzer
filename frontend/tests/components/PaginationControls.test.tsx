import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { PaginationControls } from "../../src/components/pagination/PaginationControls";

import type { ComponentProps } from "react";

function renderPagination(
  overrides: Partial<ComponentProps<typeof PaginationControls>> = {},
) {
  const onOffsetChange = vi.fn();
  const onLimitChange = vi.fn();

  const props = {
    total: 250,
    limit: 100,
    offset: 0,
    loading: false,
    onOffsetChange,
    onLimitChange,
    ...overrides,
  };

  return {
    ...render(<PaginationControls {...props} />),
    onOffsetChange,
    onLimitChange,
    user: userEvent.setup(),
  };
}

describe("PaginationControls", () => {
  it("displays the current page and record range", () => {
    renderPagination({ offset: 100 });

    expect(
      screen.getByText("Showing 101-200 of 250 samples"),
    ).toBeInTheDocument();

    expect(screen.getByText("Page 2 of 3")).toBeInTheDocument();
  });

  it("disables backward navigation on the first page", () => {
    renderPagination();

    expect(screen.getByRole("button", { name: "First" })).toBeDisabled();

    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();

    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();

    expect(screen.getByRole("button", { name: "Last" })).toBeEnabled();
  });

  it("disables forward navigation on the last page", () => {
    renderPagination({ offset: 200 });

    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();

    expect(screen.getByRole("button", { name: "Last" })).toBeDisabled();

    expect(
      screen.getByText("Showing 201-250 of 250 samples"),
    ).toBeInTheDocument();
  });

  it.each([
    ["First", 0],
    ["Previous", 0],
    ["Next", 200],
    ["Last", 200],
  ] as const)(
    "requests the correct offset when clicking %s",
    async (buttonName, expectedOffset) => {
      const { user, onOffsetChange } = renderPagination({
        offset: 100,
      });

      await user.click(screen.getByRole("button", { name: buttonName }));

      expect(onOffsetChange).toHaveBeenCalledExactlyOnceWith(expectedOffset);
    },
  );

  it("requests a new page size", async () => {
    const { user, onLimitChange } = renderPagination();

    await user.selectOptions(
      screen.getByRole("combobox", {
        name: /rows per page/i,
      }),
      "50",
    );

    expect(onLimitChange).toHaveBeenCalledExactlyOnceWith(50);
  });

  it("disables all controls while loading", async () => {
    const { user, onOffsetChange, onLimitChange } = renderPagination({
      loading: true,
    });

    for (const button of screen.getAllByRole("button")) {
      expect(button).toBeDisabled();
      await user.click(button);
    }

    expect(screen.getByRole("combobox")).toBeDisabled();

    expect(screen.getAllByText("Loading...")).toHaveLength(2);

    expect(onOffsetChange).not.toHaveBeenCalled();
    expect(onLimitChange).not.toHaveBeenCalled();
  });

  it("handles an empty dataset", () => {
    renderPagination({ total: 0 });

    expect(screen.getByText("Showing 0-0 of 0 samples")).toBeInTheDocument();

    expect(screen.getByText("Page 0 of 0")).toBeInTheDocument();

    for (const button of screen.getAllByRole("button")) {
      expect(button).toBeDisabled();
    }

    expect(screen.getByRole("combobox")).toBeEnabled();
  });
});
