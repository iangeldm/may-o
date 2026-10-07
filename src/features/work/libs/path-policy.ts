import path from "node:path"

/*
 * Dónde puede tocar el agente. Toda ruta pasa por aquí antes de leer, escribir
 * o borrar: se resuelve (relativa a la carpeta de trabajo, `~`, «Escritorio»…)
 * y se clasifica.
 *
 * - bloqueada: el sistema (Windows, Program Files…) y las rutas de red. Nunca.
 * - sensible: claves y secretos (.ssh, .env, *.pem…). Leerlas pide permiso:
 *   una página con instrucciones escondidas podría pedir que se las envíe.
 * - dentro / fuera de la carpeta de trabajo: fuera, escribir pide permiso.
 * - en una carpeta de la persona (Escritorio, Documentos…): crear algo nuevo
 *   no pide permiso; cambiar lo que ya existe, sí.
 */

export interface PathContext {
  /** La carpeta de trabajo de la conversación (absoluta). */
  workspace: string
  /** La carpeta de la persona (C:\Users\…). */
  home: string
  /** Carpetas con nombre: «escritorio» → C:\Users\…\Desktop. */
  known?: Record<string, string>
  /** C:\Windows (de %SystemRoot%). */
  systemRoot?: string
}

export interface ResolvedPath {
  path: string
  blocked: boolean
  sensitive: boolean
  inside: boolean
  /** Dentro de Escritorio, Documentos, Descargas, Imágenes, Música o Videos. */
  userFolder: boolean
}

// Lo del sistema: ni leer para escribir ni borrar.
const BLOCKED_DIRS = [
  "windows",
  "program files",
  "program files (x86)",
  "programdata\\microsoft",
  "$recycle.bin",
  "system volume information",
  "recovery",
  "boot"
]

// Secretos de la persona: leerlos pide permiso.
const SENSITIVE_PARTS = [
  ".ssh",
  ".aws",
  ".azure",
  ".gnupg",
  ".kube",
  ".docker",
  "appdata\\roaming\\microsoft\\credentials",
  "appdata\\local\\microsoft\\credentials",
  "appdata\\roaming\\microsoft\\protect",
  "appdata\\local\\google\\chrome\\user data",
  "appdata\\local\\microsoft\\edge\\user data",
  "appdata\\roaming\\mozilla\\firefox\\profiles",
  "appdata\\roaming\\may-o",
  "appdata\\roaming\\may-o-desktop"
]
const SENSITIVE_FILES =
  /(^|\\)(\.env(\..*)?|id_[a-z0-9]+|.*\.(pem|key|pfx|p12|kdbx|ppk)|credentials(\.json)?|\.npmrc|\.git-credentials|\.netrc)$/i

const win = path.win32

/** Ruta como la escribió el modelo → absoluta y clasificada. */
export function resolvePath(raw: string, context: PathContext): ResolvedPath {
  const input = raw.trim().replace(/^["']|["']$/g, "")
  // «Documentos\Facturas»: la primera parte puede ser una carpeta con nombre.
  const [first = "", ...rest] = input.split(/[\\/]+/)
  const known = context.known?.[foldKey(first)]
  const absolute = known
    ? win.join(known, ...rest)
    : input.startsWith("~")
      ? win.join(context.home, input.slice(1))
      : win.resolve(context.workspace, input)
  const normal = win.normalize(absolute)
  // Sin la barra final, salvo en la raíz de una unidad ("C:\").
  const clean = /^[a-z]:\\$/i.test(normal)
    ? normal
    : normal.replace(/[\\/]+$/, "")
  return {
    path: clean,
    blocked: isBlocked(clean, context),
    sensitive: isSensitive(clean),
    inside: isInside(clean, context.workspace),
    userFolder: Object.values(context.known ?? {}).some(
      (folder) =>
        lower(folder) !== lower(context.home) && isInside(clean, folder)
    )
  }
}

/** ¿`child` está dentro de `parent` (o es la misma)? Sin distinguir mayúsculas. */
export function isInside(child: string, parent: string): boolean {
  const relative = win.relative(lower(parent), lower(child))
  return (
    relative === "" || (!relative.startsWith("..") && !win.isAbsolute(relative))
  )
}

/** La raíz de una unidad (C:\) o una ruta del sistema o de red. */
export function isBlocked(
  target: string,
  context: Pick<PathContext, "systemRoot">
): boolean {
  if (/^\\\\/.test(target) || /^\/\//.test(target)) return true
  if (/^[a-z]:[\\/]*$/i.test(target)) return true
  const value = lower(target)
  if (context.systemRoot && isInside(value, lower(context.systemRoot)))
    return true
  const drive = value.slice(0, 3)
  return BLOCKED_DIRS.some((dir) => isInside(value, drive + dir))
}

export function isSensitive(target: string): boolean {
  const value = lower(target)
  return (
    SENSITIVE_PARTS.some((part) => value.includes(`\\${part}`)) ||
    SENSITIVE_FILES.test(value)
  )
}

/** «Escritorio», «descargas» → la clave de `known`. */
export function foldKey(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "")
    .replace(/[^a-z]/g, "")
}

function lower(value: string) {
  return win.normalize(value).toLowerCase()
}
