import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],

  test: {
    environment: "jsdom",

    include: ["tests/**/*.test.{ts,tsx}"],

    setupFiles: ["./tests/setup.ts"],

    env: {
      VITE_API_BASE_URL: "http://localhost:8000/api",
    },

    clearMocks: true,
    restoreMocks: true,

    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov"],
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/main.tsx", "src/**/*.d.ts", "src/types/**"],
    },
  },
});
