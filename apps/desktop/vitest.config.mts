import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"

// Tests de la lógica pura (`libs/`), en Node.
export default defineConfig({
  // Los .md se importan como texto (igual que en next.config.ts).
  plugins: [
    {
      name: "markdown-as-text",
      load(id) {
        if (!id.endsWith(".md")) return null
        return `export default ${JSON.stringify(readFileSync(id, "utf8"))}`
      }
    }
  ],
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
    // El motor llega como TypeScript con .md: que Vite lo transforme.
    server: { deps: { inline: [/@may-o\//] } },
    include: ["src/**/*.test.ts"],
    // Hay pruebas con git de verdad: con todo corriendo a la vez (pnpm verify) pasan de 5 s.
    testTimeout: 20_000
  }
})
