import { existsSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import type { PermissionMode } from "./permissions/approval"
import { type PathContext, resolvePath } from "./permissions/path-policy"

/*
 * Todo lo que una herramienta del agente necesita saber de la conversación:
 * su carpeta de trabajo, el modo de permisos y qué herramientas ya tienen
 * "Sí, siempre". Se arma una vez por respuesta.
 */

export interface WorkContext {
  paths: PathContext
  mode: PermissionMode
  /** Herramientas con "Sí, siempre" (por nombre). */
  allowed: Set<string>
}

interface WorkContextInput {
  /** `null`: la carpeta de la persona. */
  workspace: string | null
  mode: PermissionMode
  allowed: Set<string>
}

export function createWorkContext({
  workspace,
  mode,
  allowed
}: WorkContextInput): WorkContext {
  const home = os.homedir()
  const known = knownFolders(home)
  const base: PathContext = {
    workspace: home,
    home,
    known,
    systemRoot: process.env.SystemRoot ?? "C:\\Windows"
  }
  // La carpeta elegida, si existe y no es del sistema; si no, la de la persona.
  const chosen = workspace ? resolvePath(workspace, base) : null
  const valid = chosen && !chosen.blocked && existsSync(chosen.path)
  return {
    paths: { ...base, workspace: valid ? chosen.path : home },
    mode,
    allowed
  }
}

/** «Escritorio», «Descargas»… (con OneDrive si Windows las movió allí). */
function knownFolders(home: string): Record<string, string> {
  const folder = (name: string) => {
    const oneDrive = process.env.OneDrive
      ? path.join(process.env.OneDrive, name)
      : ""
    return oneDrive && existsSync(oneDrive) ? oneDrive : path.join(home, name)
  }
  const desktop = folder("Desktop")
  const documents = folder("Documents")
  const downloads = path.join(home, "Downloads")
  const pictures = folder("Pictures")
  const music = path.join(home, "Music")
  const videos = path.join(home, "Videos")
  return {
    escritorio: desktop,
    desktop,
    documentos: documents,
    misdocumentos: documents,
    documents,
    descargas: downloads,
    downloads,
    imagenes: pictures,
    fotos: pictures,
    pictures,
    musica: music,
    music,
    videos,
    inicio: home,
    home,
    micarpeta: home
  }
}
