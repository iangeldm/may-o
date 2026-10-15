/*
 * Compila electron/main.ts y electron/preload.ts a dist-electron/ (CommonJS).
 * main.js lleva dentro sus dependencias (electron-updater) para que el
 * instalador no necesite node_modules: el servidor de Next trae los suyos en
 * .next/standalone.
 *
 * Uso: node scripts/build-electron.mjs [--production]
 */
import nextEnv from "@next/env"
import { build } from "esbuild"

const production = process.argv.includes("--production")
const { combinedEnv } = nextEnv.loadEnvConfig(process.cwd(), !production)

// El proceso principal no lee .env: lo que necesita va escrito en main.js.
const define = {
  "process.env.NEXT_PUBLIC_API_URL": JSON.stringify(
    combinedEnv.NEXT_PUBLIC_API_URL ?? ""
  )
}

const shared = {
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node22",
  // node-pty es nativo: queda afuera y scripts/after-pack.cjs lo copia.
  external: ["electron", "node-pty"],
  sourcemap: !production,
  minify: production,
  define,
  logLevel: "warning"
}

await Promise.all([
  build({
    ...shared,
    entryPoints: ["electron/main.ts"],
    outfile: "dist-electron/main.js"
  }),
  build({
    ...shared,
    entryPoints: ["electron/preload.ts"],
    outfile: "dist-electron/preload.js"
  })
])

console.log("Electron listo en dist-electron/.")
