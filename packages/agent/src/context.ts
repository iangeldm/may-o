import { existsSync } from "node:fs"
import os from "node:os"
import type { PermissionMode } from "./permissions/approval"
import { type PathContext, resolvePath } from "./permissions/path-policy"
import { currentPlatform } from "./platform"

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
  /** Servidor con varias personas: su carpeta y lo que además puede leer. */
  jail?: { root: string; also?: string[] }
  mode: PermissionMode
  allowed: Set<string>
}

export function createWorkContext({
  workspace,
  jail,
  mode,
  allowed
}: WorkContextInput): WorkContext {
  // En una jaula, «~» y la carpeta de trabajo por defecto son su raíz; sin Escritorio ni Documentos.
  const home = jail?.root ?? os.homedir()
  const { paths } = currentPlatform()
  const base: PathContext = {
    workspace: home,
    home,
    known: jail ? {} : paths.knownFolders(home),
    systemRoot: paths.systemRoot(),
    jail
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
