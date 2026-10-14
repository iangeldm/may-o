/*
 * `next build` con `output: "standalone"` deja el servidor en
 * .next/standalone, pero sin los archivos estáticos: hay que copiarlos (lo
 * pide la guía de Next). electron-builder empaqueta esa carpeta tal cual.
 */
import { cpSync, existsSync } from "node:fs"

const STANDALONE = ".next/standalone"

if (!existsSync(`${STANDALONE}/server.js`)) {
  console.error(
    'Falta .next/standalone/server.js: revisa `output: "standalone"` en next.config.ts.'
  )
  process.exit(1)
}

cpSync(".next/static", `${STANDALONE}/.next/static`, { recursive: true })
cpSync("public", `${STANDALONE}/public`, { recursive: true })

console.log("Servidor listo en .next/standalone.")
