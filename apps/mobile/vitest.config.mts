import { resolve } from "node:path"
import { defineConfig } from "vitest/config"

// Los tests de la lógica copiada de la web (scripts/sync-shared.mjs).
export default defineConfig({
  test: { environment: "node", include: ["src/**/*.test.ts"] },
  resolve: { alias: { "@": resolve(__dirname, "src") } }
})
