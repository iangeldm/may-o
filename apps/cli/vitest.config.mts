import { readFileSync } from "node:fs"
import { defineConfig } from "vitest/config"

export default defineConfig({
  // Los .md del motor (prompts, skills oficiales) se importan como texto.
  plugins: [
    {
      name: "markdown-as-text",
      load(id) {
        if (!id.endsWith(".md")) return null
        return `export default ${JSON.stringify(readFileSync(id, "utf8"))}`
      }
    }
  ],
  // Lo que scripts/build.mjs pone al compilar.
  define: { __MAYO_VERSION__: JSON.stringify("0.0.0-test") },
  test: {
    // El motor llega como TypeScript con .md: que Vite lo transforme.
    server: { deps: { inline: [/@may-o\//] } },
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    // Nada de lo que prueban toca tu configuración real.
    env: { MAYO_HOME: "", MAYO_NO_KEYRING: "1" },
    // Hay pruebas que corren comandos de verdad: con todo a la vez (pnpm verify) pasan de 5 s.
    testTimeout: 20_000
  }
})
