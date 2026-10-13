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
  mode: PermissionMode
  allowed: Set<string>
}

export function createWorkContext({
  workspace,
  mode,
  allowed
}: WorkContextInput): WorkContext {
  const home = os.homedir()
  const { paths } = currentPlatform()
  const base: PathContext = {
    workspace: home,
    home,
    known: paths.knownFolders(home),
    systemRoot: paths.systemRoot()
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
