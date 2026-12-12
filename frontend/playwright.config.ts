import { defineConfig, devices } from "@playwright/test";
import { randomUUID } from "node:crypto";

const resetToken = process.env.ATA_E2E_RESET_TOKEN ?? randomUUID();

process.env.ATA_E2E_RESET_TOKEN = resetToken;

const pythonExecutable =
  process.env.ATA_E2E_PYTHON ??
  (process.platform === "win32"
    ? "backend/.venv/Scripts/python.exe"
    : "backend/.venv/bin/python");

export default defineConfig({
  testDir: "./e2e",

  fullyParallel: false,

  forbidOnly: Boolean(process.env.CI),

  retries: 0,

  workers: 1,

  timeout: 30_000,

  expect: {
    timeout: 10_000,
  },

  reporter: [["list"], ["html", { open: "never" }]],

  use: {
    baseURL: "http://127.0.0.1:5174",

    trace: "retain-on-failure",

    screenshot: "only-on-failure",
  },

  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
      },
    },
  ],

  webServer: [
    {
      command:
        `"${pythonExecutable}" -m uvicorn ` +
        "e2e_backend:app " +
        "--app-dir frontend/e2e " +
        "--host 127.0.0.1 --port 8001",

      cwd: "..",

      url: "http://127.0.0.1:8001/__e2e/health",

      reuseExistingServer: false,

      timeout: 60_000,

      env: {
        ATA_E2E_RESET_TOKEN: resetToken,
      },
    },

    {
      command: "npm run dev -- " + "--host 127.0.0.1 --port 5174 --strictPort",

      url: "http://127.0.0.1:5174",

      reuseExistingServer: false,

      timeout: 60_000,

      env: {
        VITE_API_BASE_URL: "/api",

        ATA_API_PROXY_TARGET: "http://127.0.0.1:8001",
      },
    },
  ],
});
