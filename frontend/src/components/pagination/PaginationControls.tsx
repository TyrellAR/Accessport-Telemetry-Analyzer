import "./PaginationControls.css";
import type { ChangeEvent } from "react";

interface PaginationControlsProps {
  total: number;
  limit: number;
  offset: number;
  loading: boolean;
  onOffsetChange: (newOffset: number) => void;
  onLimitChange: (newLimit: number) => void;
}

const PAGE_SIZE_OPTIONS = [25, 50, 100, 250, 500];

export function PaginationControls({
  total,
  limit,
  offset,
  loading,
  onOffsetChange,
  onLimitChange,
}: PaginationControlsProps) {
  const totalPages = Math.ceil(total / limit);

  const currentPage = totalPages === 0 ? 0 : Math.floor(offset / limit) + 1;

  const startRecord = total === 0 ? 0 : offset + 1;

  const endRecord = Math.min(offset + limit, total);

  const hasPreviousPage = currentPage > 1;

  const hasNextPage = offset + limit < total;

  const lastPageOffset = Math.max(0, (totalPages - 1) * limit);

  function handleFirstPage() {
    if (loading || !hasPreviousPage) return;
    onOffsetChange(0);
  }

  function handlePreviousPage() {
    if (loading || !hasPreviousPage) return;
    onOffsetChange(Math.max(0, offset - limit));
  }

  function handleNextPage() {
    if (loading || !hasNextPage) return;
    onOffsetChange(offset + limit);
  }

  function handleLastPage() {
    if (loading || !hasNextPage) return;
    onOffsetChange(lastPageOffset);
  }

  function handleLimitChange(event: ChangeEvent<HTMLSelectElement>) {
    const newLimit = Number(event.target.value);

    if (
      loading ||
      !Number.isInteger(newLimit) ||
      newLimit < 1 ||
      newLimit > 1000 ||
      newLimit === limit
    ) {
      return;
    }

    onLimitChange(newLimit);
  }

  return (
    <div className="pagination-controls">
      <div className="pagination-summary" aria-live="polite">
        {loading
          ? "Loading..."
          : `Showing ${startRecord.toLocaleString()}-${endRecord.toLocaleString()} of ${total.toLocaleString()} samples`}
      </div>

      <label className="pagination-page-size">
        rows per page:
        <select value={limit} onChange={handleLimitChange} disabled={loading}>
          {PAGE_SIZE_OPTIONS.map((pageSize) => (
            <option key={pageSize} value={pageSize}>
              {pageSize}
            </option>
          ))}
        </select>
      </label>

      <nav className="pagination-navigation" aria-label="Telemetry pagination">
        <button
          type="button"
          onClick={handleFirstPage}
          disabled={loading || !hasPreviousPage}
        >
          First
        </button>

        <button
          type="button"
          onClick={handlePreviousPage}
          disabled={loading || !hasPreviousPage}
        >
          Previous
        </button>

        <span className="pagination-page-info">
          {loading ? "Loading..." : `Page ${currentPage} of ${totalPages}`}
        </span>

        <button
          type="button"
          onClick={handleNextPage}
          disabled={loading || !hasNextPage}
        >
          Next
        </button>

        <button
          type="button"
          onClick={handleLastPage}
          disabled={loading || !hasNextPage}
        >
          Last
        </button>
      </nav>
    </div>
  );
}
