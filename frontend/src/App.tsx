import Dashboard from "./pages/Dashboard";
import "./App.css";

export default function App() {
  return (
    <div className="app-shell">
      <header className="app-header">
        <h1>Accessport Telemetry Analyzer</h1>

        <p className="app-subtitle">Vehicle performance and datalog analysis</p>
      </header>

      <Dashboard />
    </div>
  );
}
