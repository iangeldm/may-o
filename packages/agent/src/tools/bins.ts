import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { currentPlatform } from "../platform"

/*
 * Dónde está un programa del proyecto o del equipo: un paquete de
 * node_modules (como lo resuelve Node), el entorno virtual de Python o el
 * PATH. Lo usan el formateador (fs/format.ts) y los servidores LSP (lsp/).
 * Se corren sin consola: en Windows solo .exe, y los paquetes de Node con
 * el Node de este proceso (los .cmd no corren sin consola).
 */

const WINDOWS = currentPlatform().id === "windows"

/** La carpeta de un paquete instalado en `from` o más arriba. */
export function packageDir(from: string, name: string): string | null {
  let dir = path.resolve(from)
  for (;;) {
    const folder = path.join(dir, "node_modules", name)
    if (existsSync(path.join(folder, "package.json"))) return folder
    const parent = path.dirname(dir)
    if (parent === dir) return null
    dir = parent
  }
}

/** El script `bin` de un paquete instalado en `from` o más arriba. */
export function packageBin(from: string, name: string, binName: string) {
  const folder = packageDir(from, name)
  if (!folder) return null
  try {
    const { bin } = JSON.parse(
      readFileSync(path.join(folder, "package.json"), "utf8")
    ) as { bin?: string | Record<string, string> }
    const relative = typeof bin === "string" ? bin : bin?.[binName]
    if (relative && existsSync(path.join(folder, relative))) {
      return path.join(folder, relative)
    }
  } catch {
    // Un package.json roto: como si no estuviera.
  }
  return null
}

/** Un programa del entorno virtual del proyecto (.venv, venv) o del PATH. */
export function pythonTool(root: string, name: string) {
  const exe = WINDOWS ? `${name}.exe` : name
  for (const venv of [".venv", "venv"]) {
    const bin = path.join(root, venv, WINDOWS ? "Scripts" : "bin", exe)
    if (existsSync(bin)) return bin
  }
  return onPath(name)
}

/** Un ejecutable del PATH (en Windows, solo .exe). */
export function onPath(name: string) {
  const exe = WINDOWS ? `${name}.exe` : name
  for (const dir of (process.env.PATH ?? "").split(path.delimiter)) {
    if (!dir) continue
    const candidate = path.join(dir, exe)
    if (existsSync(candidate)) return candidate
  }
  return null
}

/**
 * Para correr un script de Node: el Node de este proceso. En el escritorio
 * `process.execPath` es Electron, y con esta variable se porta como Node.
 */
export const NODE_ENV = { ELECTRON_RUN_AS_NODE: "1" }
