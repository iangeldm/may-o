import { defineConfig } from "@playwright/test"

// Las pruebas e2e sobre Electron: `pnpm e2e` (antes, `node scripts/build-e2e.mjs`).
export default defineConfig({
  testDir: ".",
  testMatch: "*.spec.ts",
  // Una sola app a la vez: el puerto 47831 y el del modelo falso son fijos.
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 20_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { trace: "retain-on-failure" },
  outputDir: "../test-results/e2e"
})
