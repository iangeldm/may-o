/*
 * `next build` con `output: "standalone"` deja el servidor en
 * .next/standalone, pero sin los archivos estáticos: hay que copiarlos (lo
 * pide la guía de Next). electron-builder empaqueta esa carpeta tal cual.
 *
 * En el monorepo Next rastrea desde la raíz (outputFileTracingRoot), así que
 * el servidor queda en .next/standalone/apps/desktop/server.js. Aquí se deja
 * un .next/standalone/server.js que lo carga: Electron, las pruebas e2e y
 * after-pack siguen buscando ese archivo.
 */
import { cpSync, existsSync, writeFileSync } from "node:fs"

const STANDALONE = ".next/standalone"
const APP = `${STANDALONE}/apps/desktop`

if (!existsSync(`${APP}/server.js`)) {
  console.error(
    `Falta ${APP}/server.js: revisa \`output: "standalone"\` y outputFileTracingRoot en next.config.ts.`
  )
  process.exit(1)
}

cpSync(".next/static", `${APP}/.next/static`, { recursive: true })
cpSync("public", `${APP}/public`, { recursive: true })
writeFileSync(
  `${STANDALONE}/server.js`,
  '// El servidor de Next vive en apps/desktop (monorepo).\nrequire("./apps/desktop/server.js")\n'
)

console.log("Servidor listo en .next/standalone.")
