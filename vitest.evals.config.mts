import nextEnv from "@next/env"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"

// Grabar con el modelo de verdad usa el May-O Server de tu .env (o el de la terminal).
const { combinedEnv } = nextEnv.loadEnvConfig(process.cwd())

// Las evals del agente (src/agent/evals/*.eval.ts): `pnpm eval`. Igual que vitest.config.mts.
export default defineConfig({
  // Los .md del agente se importan como texto (igual que en next.config.ts).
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
    // La dirección de May-O Server: solo se llama al grabar (MAYO_EVAL_TOKEN).
    env: {
      NEXT_PUBLIC_API_URL:
        process.env.NEXT_PUBLIC_API_URL ??
        combinedEnv.NEXT_PUBLIC_API_URL ??
        "http://127.0.0.1:4000"
    },
    include: ["src/agent/evals/**/*.eval.ts"]
  }
})
