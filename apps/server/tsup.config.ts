import { defineConfig } from "tsup"

// Un solo archivo ESM en dist/; las dependencias quedan en node_modules.
export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  target: "node20",
  platform: "node",
  outDir: "dist",
  clean: true,
  sourcemap: true
})
