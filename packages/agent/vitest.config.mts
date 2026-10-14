import { readFileSync } from "node:fs"
import { defineConfig } from "vitest/config"

// Los .md del motor (prompts, descripciones, skills oficiales) se importan como texto.
export const markdownAsText = {
  name: "markdown-as-text",
  load(id: string) {
    if (!id.endsWith(".md")) return null
    return `export default ${JSON.stringify(readFileSync(id, "utf8"))}`
  }
}

export default defineConfig({
  plugins: [markdownAsText],
  test: {
    include: ["src/**/*.test.ts", "*.test.ts"]
  }
})
