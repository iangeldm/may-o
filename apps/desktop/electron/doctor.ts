import { app, session, systemPreferences } from "electron"
import { existsSync, readdirSync } from "node:fs"
import { readFile, statfs } from "node:fs/promises"
import net from "node:net"
import os from "node:os"
import path from "node:path"
import { redact, tailLines } from "../src/features/desktop/libs/doctor-report"
import type {
  DoctorCheck,
  DoctorReport,
  SttStatus,
  TtsStatus
} from "../src/features/desktop/types"
import { PIPER, piperDir } from "./piper"
import { SERVER, binaryDir } from "./whisper"

/*
 * `doctor`: revisa lo que suele romper May-O en un equipo (el servidor local y
 * su puerto, May-O Server, la sesión, los motores de voz, las bases SQLite de
 * Work, el micrófono, el disco) y junta el final del registro. Lo usan la
 * pantalla de fallo de arranque y Configuración → Escritorio → Diagnóstico.
 * Nunca lanza: cada revisión que falla queda como "fail" con su explicación.
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? ""
const TIMEOUT_MS = 5000
const LOG_LINES = 40
// Menos que esto libre y los modelos de voz o las copias para deshacer fallan.
const LOW_DISK_BYTES = 1024 ** 3

export interface DoctorOptions {
  origin: string
  port: number
  /** El estado del servidor de Next que arrancó la app (null en desarrollo). */
  server: () => { running: boolean; exitCode: number | null } | null
  /** El estado del whisper de los pedidos. */
  stt: () => SttStatus | undefined
  /** El estado de Piper (la voz que lee en este equipo). */
  tts: () => TtsStatus | undefined
}

export async function runDoctor(options: DoctorOptions): Promise<DoctorReport> {
  const home = os.homedir()
  const local = await checkLocalServer(options)
  const checks = await Promise.all([
    Promise.resolve(local),
    local.status === "ok" ? null : checkPort(options.port),
    checkApi(),
    checkSession(options.origin),
    checkVoice(options.stt()),
    checkReadAloud(options.tts()),
    checkSqlite(),
    checkMicrophone(),
    checkDisk()
  ])
  return {
    createdAt: new Date().toISOString(),
    version: app.getVersion(),
    platform: `${process.platform} ${os.release()} (${process.arch}) · Electron ${process.versions.electron}`,
    checks: checks
      .filter((check): check is DoctorCheck => Boolean(check))
      .map((check) => ({
        ...check,
        detail: redact(check.detail, home),
        hint: check.hint && redact(check.hint, home)
      })),
    log: redact(await readLog(), home)
  }
}

/** El archivo donde va la salida del servidor local. */
export function serverLogPath() {
  return path.join(app.getPath("userData"), "server.log")
}

async function checkLocalServer({
  origin,
  server
}: DoctorOptions): Promise<DoctorCheck> {
  const label = "Servidor local"
  const state = server()
  try {
    const response = await fetch(origin, {
      method: "HEAD",
      signal: AbortSignal.timeout(TIMEOUT_MS)
    })
    if (response.status < 500) {
      return {
        id: "server",
        label,
        status: "ok",
        detail: `Responde en ${origin}`
      }
    }
    return {
      id: "server",
      label,
      status: "fail",
      detail: `Responde con error ${response.status}`,
      hint: "Mira el registro del servidor abajo"
    }
  } catch {
    const detail =
      state && !state.running
        ? `Se detuvo${state.exitCode === null ? "" : ` (código ${state.exitCode})`}`
        : `No responde en ${origin}`
    return {
      id: "server",
      label,
      status: "fail",
      detail,
      hint: app.isPackaged
        ? "Reintenta; si sigue, reinstala May-O"
        : "En desarrollo corre `pnpm dev` (next dev en el puerto 47831)"
    }
  }
}

/** Si el servidor no responde: ¿otro programa tiene el puerto? */
function checkPort(port: number): Promise<DoctorCheck> {
  const label = `Puerto ${port}`
  return new Promise((resolve) => {
    const probe = net.createServer()
    probe.once("error", (error: NodeJS.ErrnoException) => {
      resolve(
        error.code === "EADDRINUSE"
          ? {
              id: "port",
              label,
              status: "fail",
              detail: "Otro programa lo está usando",
              hint: "Cierra la otra copia de May-O o el programa que lo usa"
            }
          : { id: "port", label, status: "warn", detail: error.message }
      )
    })
    probe.listen(port, "127.0.0.1", () => {
      probe.close(() =>
        resolve({ id: "port", label, status: "ok", detail: "Libre" })
      )
    })
  })
}

async function checkApi(): Promise<DoctorCheck> {
  const label = "May-O Server"
  if (!API_URL) {
    return {
      id: "api",
      label,
      status: "fail",
      detail: "Esta versión no sabe la dirección del servidor",
      hint: "Falta NEXT_PUBLIC_API_URL al compilar"
    }
  }
  const started = Date.now()
  try {
    const response = await fetch(`${API_URL}/api/health`, {
      signal: AbortSignal.timeout(TIMEOUT_MS)
    })
    const ms = Date.now() - started
    return response.ok
      ? { id: "api", label, status: "ok", detail: `${API_URL} (${ms} ms)` }
      : {
          id: "api",
          label,
          status: "warn",
          detail: `${API_URL} respondió ${response.status}`
        }
  } catch {
    return {
      id: "api",
      label,
      status: "warn",
      detail: `Sin respuesta de ${API_URL}`,
      hint: "Revisa tu conexión. Work con un modelo local sigue funcionando"
    }
  }
}

async function checkSession(origin: string): Promise<DoctorCheck> {
  const label = "Sesión"
  const cookies = await session.defaultSession.cookies
    .get({ url: origin })
    .catch(() => [])
  const access = cookies.find((cookie) => cookie.name === "mayo-access")
  const refresh = cookies.some((cookie) => cookie.name === "mayo-refresh")
  if (access) {
    return { id: "session", label, status: "ok", detail: "Iniciada" }
  }
  return refresh
    ? {
        id: "session",
        label,
        status: "info",
        detail: "Vencida: se renueva al abrir una página"
      }
    : {
        id: "session",
        label,
        status: "info",
        detail: "Sin iniciar"
      }
}

function checkVoice(status: SttStatus | undefined): DoctorCheck {
  const label = "Voz local (whisper)"
  const binary = path.join(binaryDir(), SERVER)
  if (!existsSync(binary)) {
    return {
      id: "voice",
      label,
      status: "warn",
      detail: "Esta versión no trae el motor de voz local",
      hint: app.isPackaged
        ? "Reinstala May-O"
        : "Corre `node scripts/prepare-voice.mjs`"
    }
  }
  if (!status || status.state === "idle") {
    return {
      id: "voice",
      label,
      status: "ok",
      detail: "Instalado (arranca al usarlo)"
    }
  }
  if (status.state === "error") {
    return {
      id: "voice",
      label,
      status: "fail",
      detail: status.message,
      hint: "Prueba otro modelo en Configuración → Asistente"
    }
  }
  const detail =
    status.state === "downloading"
      ? `Descargando ${status.model} (${Math.round(status.progress * 100)} %)`
      : status.state === "ready"
        ? `Listo: ${status.model}${status.gpu ? " en la GPU" : ""}`
        : `Arrancando ${status.model}`
  return { id: "voice", label, status: "ok", detail }
}

function checkReadAloud(status: TtsStatus | undefined): DoctorCheck {
  const label = "Lectura local (Piper)"
  if (!existsSync(path.join(piperDir(), PIPER))) {
    // Piper no publica una versión que sirva en macOS ni en ARM.
    const supported =
      process.arch === "x64" &&
      (process.platform === "win32" || process.platform === "linux")
    return {
      id: "tts",
      label,
      status: supported ? "warn" : "ok",
      detail: supported
        ? "Esta versión no trae la voz local"
        : "No disponible en este sistema (usa las voces del navegador o de la nube)",
      hint: !supported
        ? undefined
        : app.isPackaged
          ? "Reinstala May-O"
          : "Corre `node scripts/prepare-voice.mjs`"
    }
  }
  if (status?.state === "error") {
    return {
      id: "tts",
      label,
      status: "fail",
      detail: status.message,
      hint: "Elige otra voz en la llamada de voz"
    }
  }
  const detail =
    status?.state === "downloading"
      ? `Descargando ${status.voice} (${Math.round(status.progress * 100)} %)`
      : status?.state === "ready"
        ? `Listo: ${status.voice}`
        : status?.state === "starting"
          ? `Arrancando ${status.voice}`
          : "Instalado (arranca al usarlo)"
  return { id: "tts", label, status: "ok", detail }
}

/** Abre cada mayo.db de Work en solo lectura y corre `quick_check`. */
async function checkSqlite(): Promise<DoctorCheck> {
  const label = "Base de Work (SQLite)"
  let DatabaseSync: typeof import("node:sqlite").DatabaseSync
  try {
    ;({ DatabaseSync } = await import("node:sqlite"))
  } catch {
    return {
      id: "sqlite",
      label,
      status: "fail",
      detail: "Este Electron no trae node:sqlite"
    }
  }
  const root = path.join(app.getPath("userData"), "work")
  const files = existsSync(root)
    ? readdirSync(root, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => path.join(root, entry.name, "mayo.db"))
        .filter((file) => existsSync(file))
    : []
  if (files.length === 0) {
    return {
      id: "sqlite",
      label,
      status: "info",
      detail: "Aún no hay conversaciones de Work"
    }
  }
  const broken: string[] = []
  for (const file of files) {
    try {
      const db = new DatabaseSync(file, { readOnly: true })
      const row = db.prepare("PRAGMA quick_check").get() as
        Record<string, unknown> | undefined
      db.close()
      if (Object.values(row ?? {})[0] !== "ok") broken.push(file)
    } catch {
      broken.push(file)
    }
  }
  if (broken.length > 0) {
    return {
      id: "sqlite",
      label,
      status: "fail",
      detail: `${broken.length} de ${files.length} con errores: ${broken.join(", ")}`,
      hint: "Cierra May-O y restaura el .bak de esa carpeta, o escríbenos"
    }
  }
  return {
    id: "sqlite",
    label,
    status: "ok",
    detail: files.length === 1 ? "1 base sana" : `${files.length} bases sanas`
  }
}

function checkMicrophone(): DoctorCheck {
  const label = "Micrófono"
  if (process.platform === "linux") {
    return {
      id: "mic",
      label,
      status: "info",
      detail: "Linux no informa el permiso: pruébalo en Micrófono y voz"
    }
  }
  const access = systemPreferences.getMediaAccessStatus("microphone")
  if (access === "granted") {
    return { id: "mic", label, status: "ok", detail: "Permitido" }
  }
  return {
    id: "mic",
    label,
    status: access === "not-determined" ? "info" : "warn",
    detail:
      access === "not-determined"
        ? "Aún no se ha pedido"
        : `Sin permiso (${access})`,
    hint:
      process.platform === "darwin"
        ? "Ajustes del Sistema → Privacidad → Micrófono → May-O"
        : "Configuración de Windows → Privacidad → Micrófono → permitir apps de escritorio"
  }
}

async function checkDisk(): Promise<DoctorCheck> {
  const label = "Espacio en disco"
  try {
    const info = await statfs(app.getPath("userData"))
    const free = info.bavail * info.bsize
    const gb = (free / 1024 ** 3).toFixed(1)
    return free < LOW_DISK_BYTES
      ? {
          id: "disk",
          label,
          status: "warn",
          detail: `Quedan ${gb} GB`,
          hint: "Libera espacio: los modelos de voz y las copias lo necesitan"
        }
      : { id: "disk", label, status: "ok", detail: `${gb} GB libres` }
  } catch {
    return { id: "disk", label, status: "info", detail: "No se pudo medir" }
  }
}

async function readLog(): Promise<string> {
  const text = await readFile(serverLogPath(), "utf8").catch(() => "")
  return tailLines(text, LOG_LINES)
}
