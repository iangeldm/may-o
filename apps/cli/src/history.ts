import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync
} from "node:fs"
import path from "node:path"
import { dataDir } from "./config"

/*
 * Lo que escribiste en la TUI, por carpeta, para ↑/↓ aunque cierres `mayo`:
 * <home>/data/history.jsonl, una línea JSON por envío. Se queda con los
 * últimos 1000 de todas las carpetas.
 */

const KEEP = 1000
const file = () => path.join(dataDir(), "history.jsonl")

interface Entry {
  folder: string
  text: string
}

function readAll(): Entry[] {
  try {
    if (!existsSync(file())) return []
    return readFileSync(file(), "utf8")
      .split("\n")
      .filter(Boolean)
      .flatMap((line) => {
        try {
          return [JSON.parse(line) as Entry]
        } catch {
          return []
        }
      })
  } catch {
    return []
  }
}

/** Lo escrito en esta carpeta, lo más viejo primero (sin repetidos). */
export function readHistory(folder: string, limit = 100): string[] {
  const texts = readAll()
    .filter((entry) => entry.folder === folder)
    .map((entry) => entry.text)
  return [...new Set(texts.reverse())].reverse().slice(-limit)
}

export function pushHistory(folder: string, text: string) {
  if (!text.trim()) return
  try {
    mkdirSync(dataDir(), { recursive: true })
    appendFileSync(file(), `${JSON.stringify({ folder, text })}\n`)
    const all = readAll()
    if (all.length > KEEP * 1.2) {
      writeFileSync(
        file(),
        all
          .slice(-KEEP)
          .map((entry) => JSON.stringify(entry))
          .join("\n") + "\n"
      )
    }
  } catch {
    // Sin historial no pasa nada.
  }
}
