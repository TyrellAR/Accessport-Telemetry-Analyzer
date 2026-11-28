import { useRef, useState } from "react";

import { useDatalogs } from "../hooks/useDatalogs";
import { useUploadDatalog } from "../hooks/useUploadDatalog";
import { useTelemetry } from "../hooks/useTelemetry";

export default function Dashboard() {
  const { datalogs, loading, error, refresh } = useDatalogs();

  const { upload, uploading, error: uploadError } = useUploadDatalog();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [selectedDatalogId, setSelectedDatalogId] = useState<number | null>(
    null,
  );

  const {
    telemetry,
    loading: telemetryLoading,
    error: telemetryError,
  } = useTelemetry(selectedDatalogId);

  const selectedDatalog =
    datalogs.find((datalog) => datalog.id === selectedDatalogId) ?? null;

  const fileInputRef = useRef<HTMLInputElement>(null);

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
    <main>
      <h1>Accessport Telemetry Analyzer</h1>

      <section>
        <h2>Upload Datalog</h2>

        <form onSubmit={handleUpload}>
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

      <section>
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

      <h3>Telemetry Data</h3>

      {telemetryLoading ? (
        <p>Loading telemetry data...</p>
      ) : telemetryError ? (
        <p role="alert">Error: {telemetryError}</p>
      ) : telemetry.length === 0 ? (
        <p>No telemetry samples available.</p>
      ) : (
        <div>
          <p>Loaded samples: {telemetry.length}</p>

          <h4>Sample Data:</h4>
          <ul>
            <li>Timestamp: {telemetry[0].timestamp}</li>
            <li>RPM: {telemetry[0].rpm ?? "N/A"}</li>
            <li>Boost: {telemetry[0].boost ?? "N/A"}</li>
            <li>AFR: {telemetry[0].afr ?? "N/A"}</li>
            <li>Oil Temperature: {telemetry[0].oil_temp ?? "N/A"}</li>
          </ul>
        </div>
      )}

      <section>
        <h2>Datalogs</h2>

        {loading ? (
          <p>Loading datalogs...</p>
        ) : error ? (
          <p role="alert">Error: {error}</p>
        ) : datalogs.length === 0 ? (
          <p>No datalogs uploaded yet.</p>
        ) : (
          <ul>
            {datalogs.map((datalog) => (
              <li key={datalog.id}>
                <button
                  type="button"
                  onClick={() => setSelectedDatalogId(datalog.id)}
                  aria-pressed={selectedDatalogId === datalog.id}
                >
                  <strong>{datalog.filename}</strong>
                  {" - "}
                  {datalog.vehicle ?? "Unknown vehicle"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
