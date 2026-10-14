/*
 * El motor vive en ../may-o-agent y llega con `file:` (package.json): pnpm lo
 * copia a node_modules/@may-o/agent una vez y no vuelve a mirar. Este script
 * copia de nuevo `src/` y `package.json` para que dev, build, check, test y
 * e2e usen siempre lo último. Si agregas una dependencia al motor, corre
 * `pnpm install` (eso sí cambia el lockfile).
 *
 * Uso: node scripts/sync-agent.mjs
 */
import { cpSync, existsSync, rmSync } from "node:fs"
import path from "node:path"

const SOURCE = path.resolve("..", "may-o-agent")
const TARGET = path.join("node_modules", "@may-o", "agent")
// Lo mismo que excluye `files` en el package.json del motor.
const SKIP = /\.(test|eval)\.ts$|[\\/]recordings([\\/]|$)/

if (!existsSync(SOURCE)) {
  console.warn(`No encontré ${SOURCE}: sigo con la copia de ${TARGET}.`)
  process.exit(0)
}

rmSync(TARGET, { recursive: true, force: true })
cpSync(path.join(SOURCE, "package.json"), path.join(TARGET, "package.json"))
cpSync(path.join(SOURCE, "src"), path.join(TARGET, "src"), {
  recursive: true,
  filter: (file) => !SKIP.test(file)
})

console.log(`Motor copiado de ../may-o-agent a ${TARGET}.`)
