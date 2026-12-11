import { useRef, useState } from "react";

import { useDatalogs } from "../hooks/useDatalogs";
import { useUploadDatalog } from "../hooks/useUploadDatalog";
import { useTelemetry } from "../hooks/useTelemetry";
import { TelemetryTable } from "../components/telemetry/TelemetryTable";
import { PaginationControls } from "../components/pagination/PaginationControls";
import { useMetrics } from "../hooks/useMetrics";
import { TelemetryMetrics } from "../components/metrics/TelemetryMetrics";
import { useChartTelemetry } from "../hooks/useChartTelemetry";

import { TelemetryVisualization } from "../components/charts/TelemetryVisualization";

import "./Dashboard.css";

const DEFAULT_PAGE_SIZE = 100;
const INITIAL_OFFSET = 0;

export default function Dashboard() {
  const { datalogs, loading, error, refresh } = useDatalogs();

  const { upload, uploading, error: uploadError } = useUploadDatalog();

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
  } = useTelemetry(selectedDatalogId, limit, offset);

  const {
    metrics,
    loading: metricsLoading,
    error: metricsError,
  } = useMetrics(selectedDatalogId);

  const {
    samples: chartSamples,
    loading: chartLoading,
    error: chartError,
  } = useChartTelemetry(selectedDatalogId);

  const isEmptyDataset = page !== null && total === 0;

  const lastValidOffset =
    total > 0 ? Math.floor((total - 1) / limit) * limit : 0;

  const hasInvalidOffset = page !== null && offset > lastValidOffset;

  const selectedDatalog =
    datalogs.find((datalog) => datalog.id === selectedDatalogId) ?? null;

  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleDatalogSelect(datalogId: number) {
    if (datalogId === selectedDatalogId) {
      return;
    }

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

    if (!selectedFile || uploading) {
      return;
    }

    setUploadSuccess(false);

    try {
      await upload(selectedFile);
      await refresh();

      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      setUploadSuccess(true);
    } catch (err) {
      console.error("Failed to upload datalog:", err);
    }
  } // Closes handleUpload

  return (
    <main className="dashboard-layout">
      {/* Datalog sidebar */}
      <aside className="dashboard-sidebar">
        <section className="dashboard-panel">
          <h2>Datalogs</h2>

          {loading ? (
            <p>Loading datalogs...</p>
          ) : error ? (
            <p role="alert">Error: {error}</p>
          ) : datalogs.length === 0 ? (
            <p>No datalogs uploaded yet.</p>
          ) : (
            <ul className="datalog-list">
              {datalogs.map((datalog) => (
                <li key={datalog.id}>
                  <button
                    className="datalog-button"
                    type="button"
                    onClick={() => handleDatalogSelect(datalog.id)}

                    aria-pressed={selectedDatalogId === datalog.id}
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

        <section className="dashboard-panel">
          <h2>Upload Datalog</h2>

          <form className="upload-form" onSubmit={handleUpload}>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={(event) => {
                setSelectedFile(event.target.files?.[0] ?? null);
                setUploadSuccess(false);
              }}
            />

            <button type="submit" disabled={!selectedFile || uploading}>
              {uploading ? "Uploading..." : "Upload CSV"}
            </button>
          </form>
          {uploadError && <p role="alert">Upload error: {uploadError}</p>}

          {uploadSuccess && <p role="status">Datalog uploaded successfully.</p>}
        </section>

        {/* Selected Datalog */}
        <section className="dashboard-panel">
          <h2>Selected Datalog</h2>

          {selectedDatalog ? (
            <div>
              <p>Filename: {selectedDatalog.filename}</p>
              <p>Vehicle: {selectedDatalog.vehicle ?? "Unknown vehicle"}</p>
              <p>Ready for telemetry analysis.</p>
            </div>
          ) : (
            <p>Select a datalog to view its details.</p>
          )}
        </section>
        <section className="dashboard-panel">
          <h2>Telemetry Metrics</h2>

          <TelemetryMetrics
            metrics={metrics}
            loading={metricsLoading}
            error={metricsError}
          />
        </section>

        <section className="dashboard-panel">
          <h2>Telemetry Visualization</h2>

          <TelemetryVisualization
            samples={chartSamples}
            loading={chartLoading}
            error={chartError}
            datalogId={selectedDatalogId}
          />
        </section>

        {/* Telemetry presentation */}
        <div className="dashboard-panel">
          {selectedDatalogId === null ? (
            <p>Select a datalog to view telemetry.</p>
          ) : (
            <>
              {telemetryLoading ? (
                <p role="status">Loading telemetry data...</p>
              ) : telemetryError ? (
                <p role="alert">Error: {telemetryError}</p>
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
        </div>
      </div>
    </main>
  );
}
