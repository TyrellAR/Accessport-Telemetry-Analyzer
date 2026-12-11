import type { TelemetrySample } from "../../types/telemetry";

import "./TelemetryTable.css";

type TelemetryTableProps = {
  samples: TelemetrySample[];
};

export function TelemetryTable({ samples }: TelemetryTableProps) {
  if (samples.length === 0) {
    return (
      <section className="telemetry-table">
        <h3>Telemetry Samples</h3>
        <p>No telemetry samples available.</p>
      </section>
    );
  }

  return (
    <section className="telemetry-table">
      <header className="telemetry-table-header">
        <div>
          <h3>Telemetry Samples</h3>
          <p className="telemetry-table-description">
            Recorded vehicle telemetry
          </p>
        </div>

        <span className="telemetry-table-count">
          {samples.length.toLocaleString()} samples on this page{" "}
        </span>
      </header>

      <div
        className="telemetry-table-scroll"
        tabIndex={0}
        role="region"
        aria-label="Scrollable telemetry data table"
      >
        <table className="telemetry-table-data">
          <caption className="telemetry-table-caption">
            Recorded vehicle telemetry
          </caption>

          <thead>
            <tr>
              <th scope="col">Time (s)</th>
              <th scope="col">RPM</th>
              <th scope="col">Boost (psi)</th>
              <th scope="col">AFR</th>
              <th scope="col">Oil Temperature (°F)</th>
            </tr>
          </thead>

          <tbody>
            {samples.map((sample, index) => (
              <tr key={`${sample.timestamp}-${index}`}>
                <td className="telemetry-value-time">
                  {sample.timestamp.toFixed(3)}
                </td>

                <td className="telemetry-value-rpm">{sample.rpm ?? "N/A"}</td>

                <td className="telemetry-value-boost">
                  {sample.boost?.toFixed(2) ?? "N/A"}
                </td>

                <td className="telemetry-value-afr">
                  {sample.afr?.toFixed(2) ?? "N/A"}
                </td>

                <td className="telemetry-value-temperature">
                  {sample.oil_temp?.toFixed(1) ?? "N/A"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
