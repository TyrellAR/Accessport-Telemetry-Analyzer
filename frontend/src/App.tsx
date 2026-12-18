import { useState } from "react";
import Dashboard from "./pages/Dashboard";
import { setAdminToken } from "./api/client";
import "./App.css";

const isDevelopment = import.meta.env.DEV || import.meta.env.MODE === "test";

const isLoopback =
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1";

export default function App() {
  const [isAdmin, setIsAdmin] = useState(isDevelopment);

  function handleAdminAccess() {
    const token = window.prompt("Enter administrative API token:");

    if (!token?.trim()) {
      return;
    }

    setAdminToken(token.trim());
    setIsAdmin(true);
  }

  function handleExitAdmin() {
    setAdminToken(null);
    setIsAdmin(false);
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <h1>Accessport Telemetry Analyzer</h1>

        <p className="app-subtitle">Vehicle performance and datalog analysis</p>

        {!isDevelopment && (
          <p>
            {isAdmin
              ? "Administrative mode"
              : "Public demonstration — read-only"}
          </p>
        )}

        {!isDevelopment && isLoopback && (
          <button
            type="button"
            onClick={isAdmin ? handleExitAdmin : handleAdminAccess}
          >
            {isAdmin ? "Exit admin mode" : "Admin access"}
          </button>
        )}
        {!isAdmin && (
          <p className="app-demo-guide">
            Select a demonstration datalog to explore vehicle metrics,
            interactive sensor charts, and recorded telemetry.
          </p>
        )}

        <a
          className="app-source-link"
          href="https://github.com/TyrellAR/Accessport-Telemetry-Analyzer"
          target="_blank"
          rel="noopener noreferrer"
        >
          View source on GitHub
        </a>
      </header>

      <Dashboard key={isAdmin ? "admin" : "public"} isAdmin={isAdmin} />
    </div>
  );
}
