import { createHash } from "node:crypto"
import { promises as fs } from "node:fs"
import path from "node:path"

/*
 * Leer antes de editar (como hermes, file_tools_write_guards.py): el agente
 * solo puede cambiar un archivo que ya existe si lo leyó en esta conversación
 * y no cambió desde entonces. Así no pisa cambios de la persona ni edita a
 * ciegas.
 */

interface ReadMark {
  mtimeMs: number
  hash: string
}

export class ReadTracker {
  private marks = new Map<string, ReadMark>()

  /** Anota la versión que vio el agente (al leer o al escribir él mismo). */
  async remember(file: string) {
    const mark = await snapshot(file)
    if (mark) this.marks.set(key(file), mark)
  }

  /** Lanza un error que el modelo puede corregir si no lo leyó o cambió. */
  async assertFresh(file: string) {
    const seen = this.marks.get(key(file))
    if (!seen) {
      throw new StaleFileError(
        `Lee «${path.basename(file)}» con fs_read antes de editarlo.`
      )
    }
    const now = await snapshot(file)
    if (!now) return
    if (now.mtimeMs !== seen.mtimeMs && now.hash !== seen.hash) {
      throw new StaleFileError(
        `«${path.basename(file)}» cambió desde que lo leíste (quizás lo editó la persona). Léelo otra vez antes de editarlo.`
      )
    }
  }
}

export class StaleFileError extends Error {
  override name = "ToolError"
}

function key(file: string) {
  return path.resolve(file).toLowerCase()
}

async function snapshot(file: string): Promise<ReadMark | null> {
  try {
    const [stats, content] = await Promise.all([
      fs.stat(file),
      fs.readFile(file)
    ])
    return {
      mtimeMs: stats.mtimeMs,
      hash: createHash("sha1").update(content).digest("hex")
    }
  } catch {
    return null
  }
}
