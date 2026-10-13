import { realpathSync } from "node:fs"
import path from "node:path"
import { currentPlatform } from "../platform"
import { isAgentSpill } from "./hardline"

/*
 * Dónde puede tocar el agente. Toda ruta pasa por aquí antes de leer, escribir
 * o borrar: se resuelve (relativa a la carpeta de trabajo, `~`, «Escritorio»…)
 * y se clasifica.
 *
 * - bloqueada: el sistema (Windows, Program Files, /etc, /System…) y las rutas
 *   de red. Nunca.
 * - sensible: claves y secretos (.ssh, .env, *.pem…). Leerlas pide permiso:
 *   una página con instrucciones escondidas podría pedir que se las envíe.
 * - dentro / fuera de la carpeta de trabajo: fuera, escribir pide permiso.
 * - en una carpeta de la persona (Escritorio, Documentos…): crear algo nuevo
 *   no pide permiso; cambiar lo que ya existe, sí.
 *
 * Se clasifica la ruta REAL: un enlace o junction dentro de la carpeta que
 * apunta afuera (`mklink /J salida C:\Users\ana`) cuenta como afuera.
 */

export interface PathContext {
  /** La carpeta de trabajo de la conversación (absoluta). */
  workspace: string
  /** La carpeta de la persona (C:\Users\…, /Users/…). */
  home: string
  /** Carpetas con nombre: «escritorio» → C:\Users\…\Desktop. */
  known?: Record<string, string>
  /** C:\Windows (de %SystemRoot%). */
  systemRoot?: string
  /** Rutas de Windows o POSIX (por defecto, las de este equipo). */
  platform?: "windows" | "posix"
  /**
   * Sigue enlaces y junctions (por defecto, `fs.realpathSync.native` en el
   * mismo sistema; en las pruebas se cambia).
   */
  realpath?: (target: string) => string
  /**
   * Varias personas en un servidor: fuera de `root` todo queda bloqueado
   * (también por enlaces), salvo dentro de `also` (el spill del agente).
   */
  jail?: { root: string; also?: string[] }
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
const BLOCKED_POSIX = [
  "/bin",
  "/sbin",
  "/boot",
  "/dev",
  "/etc",
  "/lib",
  "/lib64",
  "/proc",
  "/sys",
  "/usr",
  "/opt",
  "/private/etc",
  "/private/var/db",
  "/var/db",
  "/var/root",
  "/system",
  "/library",
  "/applications",
  "/cores"
]

// Secretos de la persona: leerlos pide permiso.
const SENSITIVE_PARTS = [
  ".ssh",
  ".aws",
  ".azure",
  ".gnupg",
  ".kube",
  ".docker",
  ".config\\gh",
  ".config\\gcloud",
  "appdata\\roaming\\microsoft\\credentials",
  "appdata\\local\\microsoft\\credentials",
  "appdata\\roaming\\microsoft\\protect",
  "appdata\\local\\google\\chrome\\user data",
  "appdata\\local\\microsoft\\edge\\user data",
  "appdata\\roaming\\mozilla\\firefox\\profiles",
  "appdata\\roaming\\may-o",
  "appdata\\roaming\\may-o-desktop",
  "library\\keychains",
  "library\\cookies",
  "library\\application support\\google\\chrome",
  "library\\application support\\firefox",
  "library\\application support\\may-o",
  ".config\\google-chrome",
  ".mozilla",
  ".config\\may-o"
]
const SENSITIVE_FILES =
  /(^|\\)(\.env(\..*)?|id_[a-z0-9]+|.*\.(pem|key|pfx|p12|kdbx|ppk)|credentials(\.json)?|\.npmrc|\.pypirc|\.git-credentials|\.netrc)$/i

function local(): "windows" | "posix" {
  return currentPlatform().paths.flavor
}

function pathsFor(platform: "windows" | "posix") {
  return platform === "windows" ? path.win32 : path.posix
}

/** Ruta como la escribió el modelo → absoluta y clasificada. */
export function resolvePath(raw: string, context: PathContext): ResolvedPath {
  const platform = context.platform ?? local()
  const p = pathsFor(platform)
  const input = raw.trim().replace(/^["']|["']$/g, "")
  // «Documentos\Facturas»: la primera parte puede ser una carpeta con nombre.
  const [first = "", ...rest] = input.split(/[\\/]+/)
  const known = context.known?.[foldKey(first)]
  const absolute = known
    ? p.join(known, ...rest)
    : input.startsWith("~")
      ? p.join(context.home, input.slice(1))
      : p.resolve(context.workspace, input)
  const clean = trimSlash(p.normalize(absolute), platform)
  const view = { platform, home: context.home }
  // Lo bloqueado ni se toca en disco (una ruta de red tarda segundos en fallar).
  if (isBlocked(clean, { ...context, platform })) {
    return {
      path: clean,
      blocked: true,
      sensitive: isSensitive(clean, view),
      inside: false,
      userFolder: false
    }
  }
  const real = followLinks(clean, context, platform)
  const workspace = followLinks(context.workspace, context, platform)
  return {
    path: clean,
    blocked:
      isBlocked(real, { ...context, platform }) ||
      outsideJail(clean, real, context, platform),
    sensitive: isSensitive(clean, view) || isSensitive(real, view),
    // Dentro solo si la ruta escrita Y la real lo están.
    inside:
      isInside(clean, context.workspace, platform) &&
      isInside(real, workspace, platform),
    userFolder: Object.values(context.known ?? {}).some(
      (folder) =>
        key(folder, platform) !== key(context.home, platform) &&
        isInside(real, followLinks(folder, context, platform), platform)
    )
  }
}

/** ¿Fuera de la jaula? La ruta escrita y la real tienen que estar dentro. */
function outsideJail(
  clean: string,
  real: string,
  context: PathContext,
  platform: "windows" | "posix"
): boolean {
  if (!context.jail) return false
  const roots = [context.jail.root, ...(context.jail.also ?? [])]
  return !roots.some(
    (root) =>
      isInside(clean, root, platform) &&
      isInside(real, followLinks(root, context, platform), platform)
  )
}

/**
 * La ruta real: el ancestro más cercano que existe, con sus enlaces
 * resueltos, más lo que falta (lo que aún no existe no puede ser un enlace).
 */
function followLinks(
  target: string,
  context: PathContext,
  platform: "windows" | "posix"
): string {
  const p = pathsFor(platform)
  const resolve =
    context.realpath ??
    (platform === local() ? (item: string) => realpathSync.native(item) : null)
  if (!resolve) return target
  const missing: string[] = []
  let current = target
  for (let i = 0; i < 64; i++) {
    try {
      const real = resolve(current)
      return trimSlash(p.join(real, ...missing.reverse()), platform)
    } catch {
      const parent = p.dirname(current)
      if (parent === current) return target
      missing.push(p.basename(current))
      current = parent
    }
  }
  return target
}

/** ¿`child` está dentro de `parent` (o es la misma)? */
function isInside(
  child: string,
  parent: string,
  platform: "windows" | "posix" = local()
): boolean {
  const p = pathsFor(platform)
  const relative = p.relative(key(parent, platform), key(child, platform))
  return (
    relative === "" || (!relative.startsWith("..") && !p.isAbsolute(relative))
  )
}

/** La raíz de una unidad (C:\, /) o una ruta del sistema o de red. */
export function isBlocked(
  target: string,
  context: Pick<PathContext, "systemRoot" | "platform">
): boolean {
  const platform = context.platform ?? local()
  if (platform === "posix") {
    if (target === "/" || /^\/+$/.test(target)) return true
    // En minúsculas también en Linux: bloquear de más /System no hace daño.
    const value = key(target, "posix").toLowerCase()
    return BLOCKED_POSIX.some((dir) => isInside(value, dir, "posix"))
  }
  if (/^\\\\/.test(target) || /^\/\//.test(target)) return true
  if (/^[a-z]:[\\/]*$/i.test(target)) return true
  const value = key(target, "windows")
  if (
    context.systemRoot &&
    isInside(value, key(context.systemRoot, "windows"), "windows")
  ) {
    return true
  }
  const drive = value.slice(0, 3)
  return BLOCKED_DIRS.some((dir) => isInside(value, drive + dir, "windows"))
}

function isSensitive(
  target: string,
  { platform, home }: { platform: "windows" | "posix"; home: string }
): boolean {
  // Todo con `\` y en minúsculas: una sola lista para los dos sistemas.
  const value = target.replaceAll("/", "\\").toLowerCase()
  if (isAgentSpill(value)) return false
  const homeKey = home.replaceAll("/", "\\").toLowerCase()
  // En macOS/Linux, Library y .config solo cuentan dentro de la carpeta personal.
  const parts =
    platform === "posix"
      ? SENSITIVE_PARTS.filter(
          (part) =>
            !/^(library|\.config)\\/.test(part) ||
            value.startsWith(`${homeKey}\\${part}`)
        )
      : SENSITIVE_PARTS
  return (
    parts.some((part) => value.includes(`\\${part}`)) ||
    SENSITIVE_FILES.test(value)
  )
}

/** «Escritorio», «descargas» → la clave de `known`. */
function foldKey(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "")
    .replace(/[^a-z]/g, "")
}

/** Para comparar: Windows y macOS no distinguen mayúsculas; Linux sí. */
function key(value: string, platform: "windows" | "posix") {
  const normal = pathsFor(platform).normalize(value)
  const insensitive =
    platform === "windows" ||
    (platform === local() && currentPlatform().paths.caseInsensitive)
  return insensitive ? normal.toLowerCase() : normal
}

/** Sin la barra final, salvo en la raíz ("C:\", "/"). */
function trimSlash(value: string, platform: "windows" | "posix") {
  if (platform === "windows") {
    return /^[a-z]:\\$/i.test(value) ? value : value.replace(/[\\/]+$/, "")
  }
  return value === "/" ? value : value.replace(/\/+$/, "")
}
