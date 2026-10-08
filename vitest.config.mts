import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"

// Tests de la lógica pura (`libs/`), en Node.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // `server-only` falla fuera de Next.js: en los tests es un archivo vacío.
      "server-only": fileURLToPath(
        new URL("./src/libs/testing/server-only.ts", import.meta.url)
      )
    }
  },
  test: {
    // La dirección de May-O Server (las pruebas nunca lo llaman).
    env: { NEXT_PUBLIC_API_URL: "http://127.0.0.1:4000" },
    include: ["src/**/*.test.ts"]
  }
})
