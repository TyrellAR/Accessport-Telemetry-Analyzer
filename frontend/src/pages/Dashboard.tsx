import { lazy, Suspense, useRef, useState } from "react";
import { useDatalogs } from "../hooks/useDatalogs";
import { useUploadDatalog } from "../hooks/useUploadDatalog";
import { useTelemetry } from "../hooks/useTelemetry";
import { TelemetryTable } from "../components/telemetry/TelemetryTable";
import { PaginationControls } from "../components/pagination/PaginationControls";
import { useMetrics } from "../hooks/useMetrics";
import { TelemetryMetrics } from "../components/metrics/TelemetryMetrics";
import { useChartTelemetry } from "../hooks/useChartTelemetry";

import { useDeleteDatalog } from "../hooks/useDeleteDatalog";
import { RequestError } from "../components/common/RequestError";
import { ChartErrorBoundary } from "../components/common/ChartErrorBoundary";

import "./Dashboard.css";

const TelemetryVisualization = lazy(() =>
  import("../components/charts/TelemetryVisualization").then((module) => ({
    default: module.TelemetryVisualization,
  })),
);

const DEFAULT_PAGE_SIZE = 100;
const INITIAL_OFFSET = 0;

interface DashboardProps {
  isAdmin?: boolean;
}

export default function Dashboard({
  isAdmin = import.meta.env.DEV || import.meta.env.MODE === "test",
}: DashboardProps) {
  const { datalogs, loading, error, refresh } = useDatalogs();

  const { upload, uploading, error: uploadError } = useUploadDatalog();

  const {
    remove,
    deleting,
    error: deleteError,
    clearError: clearDeleteError,
  } = useDeleteDatalog();

  const [deleteSuccess, setDeleteSuccess] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [selectedDatalogId, setSelectedDatalogId] = useState<number | null>(
    null,
  );
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);
  const [offset, setOffset] = useState(INITIAL_OFFSET);

  const {
    telemetry,
    total,
    page,
    loading: telemetryLoading,
    error: telemetryError,
    retry: retryTelemetry,
  } = useTelemetry(selectedDatalogId, limit, offset);

  const {
    metrics,
    loading: metricsLoading,
    error: metricsError,
    retry: retryMetrics,
  } = useMetrics(selectedDatalogId);

  const {
    samples: chartSamples,
    loading: chartLoading,
    error: chartError,
    retry: retryChart,
  } = useChartTelemetry(selectedDatalogId);

  const isEmptyDataset = page !== null && total === 0;

  const lastValidOffset =
    total > 0 ? Math.floor((total - 1) / limit) * limit : 0;

  const hasInvalidOffset = page !== null && offset > lastValidOffset;

  const selectedDatalog =
    datalogs.find((datalog) => datalog.id === selectedDatalogId) ?? null;

  const fileInputRef = useRef<HTMLInputElement>(null);

  const mutationRef = useRef(false);

  const [mutationPending, setMutationPending] = useState(false);

  const isMutationPending = mutationPending || uploading || deleting;

  function handleDatalogSelect(datalogId: number) {
    if (
      mutationRef.current ||
      isMutationPending ||
      datalogId === selectedDatalogId
    ) {
      return;
    }

    clearDeleteError();
    setDeleteSuccess(null);

    setSelectedDatalogId(datalogId);
    setOffset(INITIAL_OFFSET);
  }

  function handleOffsetChange(newOffset: number) {
    if (
      telemetryLoading ||
      page === null ||
      !Number.isInteger(newOffset) ||
      newOffset < INITIAL_OFFSET ||
      newOffset % limit !== 0 ||
      newOffset > lastValidOffset ||
      newOffset === offset
    ) {
      return;
    }

    setOffset(newOffset);
  }

  function handleLimitChange(newLimit: number) {
    if (
      !Number.isInteger(newLimit) ||
      newLimit < 1 ||
      newLimit > 1000 ||
      newLimit === limit
    ) {
      return;
    }

    setLimit(newLimit);
    setOffset(INITIAL_OFFSET);
  }

  async function handleUpload(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!isAdmin || !selectedFile || mutationRef.current || isMutationPending) {
      return;
    }

    mutationRef.current = true;
    setMutationPending(true);
    setUploadSuccess(false);

    try {
      await upload(selectedFile);

      setSelectedFile(null);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      setUploadSuccess(true);

      await refresh();
    } catch (err) {
      console.error("Failed to upload datalog:", err);
    } finally {
      mutationRef.current = false;
      setMutationPending(false);
    }
  }

  async function handleDeleteDatalog() {
    if (
      !isAdmin ||
      selectedDatalog === null ||
      mutationRef.current ||
      isMutationPending
    ) {
      return;
    }

    const datalogId = selectedDatalog.id;
    const filename = selectedDatalog.filename;

    const confirmed = window.confirm(
      `Delete "${filename}"?\n\n` +
        "This will permanently delete the datalog " +
        "and all associated telemetry samples.",
    );

    if (!confirmed) {
      return;
    }

    mutationRef.current = true;
    setMutationPending(true);
    setDeleteSuccess(null);

    try {
      await remove(datalogId);

      setSelectedDatalogId(null);
      setOffset(INITIAL_OFFSET);

      setDeleteSuccess(`Successfully deleted "${filename}".`);

      await refresh();
    } catch (err) {
      console.error("Failed to delete datalog:", err);
    } finally {
      mutationRef.current = false;
      setMutationPending(false);
    }
  }

  return (
    <main className="dashboard-layout">
      {/* Datalog sidebar */}
      <aside className="dashboard-sidebar">
        <section
          className="dashboard-panel"
          aria-labelledby="datalogs-heading"
          aria-busy={loading}
        >
          <h2 id="datalogs-heading">Datalogs</h2>

          {loading ? (
            <p role="status">Loading datalogs...</p>
          ) : error ? (
            <RequestError
              message={`Datalog error: ${error}`}
              onRetry={() => refresh()}
            />
          ) : datalogs.length === 0 ? (
            <p>
              {isAdmin
                ? "No datalogs uploaded yet."
                : "No demonstration datalogs are currently available."}
            </p>
          ) : (
            <ul className="datalog-list">
              {datalogs.map((datalog) => (
                <li key={datalog.id}>
                  <button
                    className="datalog-button"
                    type="button"
                    onClick={() => handleDatalogSelect(datalog.id)}

                    aria-pressed={selectedDatalogId === datalog.id}
                    disabled={isMutationPending}
                  >
                    <strong>{datalog.filename}</strong>

                    <span className="datalog-vehicle">
                      {datalog.vehicle ?? "Unknown vehicle"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </aside>

      {/* Main dashboard content */}
      <div className="dashboard-content">
        {/* Upload Datalog */}
        {isAdmin && (
          <section className="dashboard-panel">
            <h2>Upload Datalog</h2>

            <form className="upload-form" onSubmit={handleUpload}>
              <label htmlFor="datalog-file" className="visually-hidden">
                Select a COBB Accessport CSV datalog
              </label>

              <input
                id="datalog-file"
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                disabled={isMutationPending}
                onChange={(event) => {
                  setSelectedFile(event.target.files?.[0] ?? null);
                  setUploadSuccess(false);
                }}
              />

              <button
                type="submit"
                disabled={!selectedFile || isMutationPending}
              >
                {uploading ? "Uploading..." : "Upload CSV"}
              </button>
            </form>
            {uploadError && <p role="alert">Upload error: {uploadError}</p>}

            {uploadSuccess && (
              <p role="status">Datalog uploaded successfully.</p>
            )}
          </section>
        )}

        <section className="dashboard-panel">
          <h2>Selected Datalog</h2>

          {selectedDatalog ? (
            <div className="selected-datalog-details">
              <div>
                <p>Filename: {selectedDatalog.filename}</p>

                <p>Vehicle: {selectedDatalog.vehicle ?? "Unknown vehicle"}</p>

                <p>Ready for telemetry analysis.</p>
              </div>
              {isAdmin && (
                <button
                  className="delete-datalog-button"
                  type="button"
                  onClick={handleDeleteDatalog}
                  disabled={isMutationPending}
                >
                  {deleting ? "Deleting..." : "Delete datalog"}
                </button>
              )}
            </div>
          ) : (
            <p>Select a datalog to view its details.</p>
          )}

          {deleteError && (
            <p role="alert" className="dashboard-error">
              Delete error: {deleteError}
            </p>
          )}

          {deleteSuccess && (
            <p role="status" className="dashboard-success">
              {deleteSuccess}
            </p>
          )}
        </section>
        <section
          className="dashboard-panel"
          aria-labelledby="metrics-heading"
          aria-busy={metricsLoading}
        >
          <h2 id="metrics-heading">Telemetry Metrics</h2>

          {metricsError !== null ? (
            <RequestError
              message={`Metrics error: ${metricsError}`}
              onRetry={retryMetrics}
            />
          ) : (
            <TelemetryMetrics
              metrics={metrics}
              loading={metricsLoading}
              error={metricsError}
            />
          )}
        </section>

        <section
          className="dashboard-panel"
          aria-labelledby="visualization-heading"
          aria-busy={chartLoading}
        >
          <h2 id="visualization-heading">Telemetry Visualization</h2>

          {selectedDatalogId === null ? (
            <p>Select a datalog to view visualization.</p>
          ) : chartError !== null ? (
            <RequestError
              message={`Chart error: ${chartError}`}
              onRetry={retryChart}
            />
          ) : (
            <ChartErrorBoundary key={selectedDatalogId}>
              <Suspense
                fallback={<p role="status">Loading visualization module...</p>}
              >
                <TelemetryVisualization
                  samples={chartSamples}
                  loading={chartLoading}
                  error={chartError}
                  datalogId={selectedDatalogId}
                />
              </Suspense>
            </ChartErrorBoundary>
          )}
        </section>
        {/* Telemetry presentation */}
        <section
          className="dashboard-panel"
          aria-labelledby="telemetry-heading"
          aria-busy={telemetryLoading}
        >
          <h2 id="telemetry-heading">Telemetry Data</h2>

          {selectedDatalogId === null ? (
            <p>Select a datalog to view telemetry.</p>
          ) : (
            <>
              {telemetryLoading ? (
                <p role="status">Loading telemetry data...</p>
              ) : telemetryError ? (
                <RequestError
                  message={`Telemetry error: ${telemetryError}`}
                  onRetry={retryTelemetry}
                />
              ) : hasInvalidOffset ? (
                <div>
                  <p role="status">
                    The requested telemetry page is no longer available.
                  </p>

                  <button
                    type="button"
                    onClick={() => handleOffsetChange(lastValidOffset)}
                  >
                    Return to valid page
                  </button>
                </div>
              ) : isEmptyDataset ? (
                <p role="status">
                  No telemetry samples are available for this datalog.
                </p>
              ) : (
                <TelemetryTable samples={telemetry} />
              )}

              {!telemetryError &&
                !hasInvalidOffset &&
                (telemetryLoading || page !== null) && (
                  <PaginationControls
                    total={total}
                    limit={limit}
                    offset={offset}
                    loading={telemetryLoading}
                    onOffsetChange={handleOffsetChange}
                    onLimitChange={handleLimitChange}
                  />
                )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
