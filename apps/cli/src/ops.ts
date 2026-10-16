import { execFileSync, spawn } from "node:child_process"
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync
} from "node:fs"
import os from "node:os"
import path from "node:path"
import { DatabaseSync } from "node:sqlite"
import { detectPlatform } from "@may-o/agent"
import { localAdmin } from "./admin"
import { checkServer, forgetServerToken, saveServerToken } from "./backend"
import { mayoHome, readConfig, writeConfig } from "./config"
import {
  LOG_PARTS,
  type LogLevel,
  type LogLine,
  type LogPart,
  followLogs,
  log,
  parseSince,
  readLogs
} from "./logs"

/*
 * Lo que sirve para mantener un `mayo serve` andando (como Hermes):
 *
 *   mayo connect <url>          conectarse a un servidor (token por stdin o pegado)
 *   mayo servers | disconnect   los guardados
 *   mayo logs [serve|gateway]   registros (-f sigue, --level, --since 1h)
 *   mayo backup | restore       copia de config y datos (SQLite seguro)
 *   mayo service …              arrancar solo con el equipo (y volver si se cae)
 *   mayo supervise <parte>      lo que corre el servicio: reinicia si se cae
 */

const print = (text: string) => {
  process.stdout.write(`${text}\n`)
  return 0
}
const fail = (text: string) => {
  process.stderr.write(`${text}\n`)
  return 1
}

// --- Servidores remotos -----------------------------------------------------------

export async function connectCommand(
  url: string | undefined,
  options: { name?: string; readSecret: (label: string) => Promise<string> }
): Promise<number> {
  if (!url) return fail("mayo connect <https://tu-servidor> [--name nombre]")
  let base: string
  try {
    base = new URL(url).toString().replace(/\/+$/, "")
  } catch {
    return fail(`«${url}» no es una dirección (https://…).`)
  }
  if (
    base.startsWith("http://") &&
    !/\/\/(127\.0\.0\.1|localhost|\[::1\])/.test(base)
  ) {
    process.stderr.write(
      "Ojo: http:// sin cifrar fuera de este equipo deja ver el token. Usa https://.\n"
    )
  }
  const token = (
    await options.readSecret("Token de ese servidor (mayo_…): ")
  ).trim()
  if (!token) return fail("Falta el token (lo da `mayo users add` allá).")
  try {
    const who = await checkServer(base, token)
    await saveServerToken(base, token)
    const name = (options.name ?? new URL(base).hostname).toLowerCase()
    const servers = (readConfig().servers ?? []).filter(
      (item) => item.name !== name && item.url !== base
    )
    writeConfig({ servers: [...servers, { name, url: base }] })
    return print(
      [
        `Conectado a ${base} como ${who.name} (${who.role === "admin" ? "dueña" : "invitada"}).`,
        `Ábrelo con: mayo --server ${name}`,
        ...(who.role === "admin"
          ? ["Lo administras con /server dentro de mayo."]
          : [])
      ].join("\n")
    )
  } catch (error) {
    return fail((error as Error).message)
  }
}

export function serversCommand(): number {
  const servers = readConfig().servers ?? []
  if (servers.length === 0)
    return print("Ninguno todavía: mayo connect https://tu-servidor")
  return print(
    servers.map((item) => `${item.name.padEnd(20)} ${item.url}`).join("\n")
  )
}

export async function disconnectCommand(name: string | undefined) {
  const servers = readConfig().servers ?? []
  const found = servers.find((item) => item.name === name || item.url === name)
  if (!found) return fail("mayo disconnect <nombre> (mira mayo servers)")
  await forgetServerToken(found.url)
  writeConfig({
    servers: servers.filter((item) => item !== found).length
      ? servers.filter((item) => item !== found)
      : undefined
  })
  return print(`Listo: olvidé ${found.name} y su token.`)
}

/** El servidor por nombre o dirección (`--server`). */
export function findServer(value: string) {
  const servers = readConfig().servers ?? []
  return (
    servers.find((item) => item.name === value.toLowerCase()) ??
    servers.find((item) => item.url === value.replace(/\/+$/, ""))
  )
}

// --- Registros --------------------------------------------------------------------

const line = (item: LogLine) =>
  `${item.at.slice(0, 19).replace("T", " ")}  ${item.level.padEnd(5)} ${item.text}`

export async function logsCommand(
  part: string | undefined,
  options: { follow?: boolean; level?: string; since?: string; lines?: string }
): Promise<number> {
  const parts: LogPart[] = part
    ? LOG_PARTS.includes(part as LogPart)
      ? [part as LogPart]
      : []
    : [...LOG_PARTS]
  if (parts.length === 0)
    return fail("mayo logs [serve|gateway] [-f] [--level warn] [--since 1h]")
  const level =
    options.level === "warn" || options.level === "error"
      ? (options.level as LogLevel)
      : "info"
  const sinceMs = parseSince(options.since)
  if (options.since && sinceMs === null)
    return fail("--since va como 30m, 2h o 1d.")
  const all = parts
    .flatMap((name) =>
      readLogs(name, {
        lines: Number(options.lines) || 200,
        level,
        sinceMs
      }).map((item) => ({ ...item, part: name }))
    )
    .sort((a, b) => a.at.localeCompare(b.at))
  for (const item of all)
    process.stdout.write(
      `${parts.length > 1 ? `[${item.part}] ` : ""}${line(item)}\n`
    )
  if (all.length === 0 && !options.follow) print("Sin registros todavía.")
  if (!options.follow) return 0
  const stops = parts.map((name) =>
    followLogs(
      name,
      (item) =>
        process.stdout.write(
          `${parts.length > 1 ? `[${name}] ` : ""}${line(item)}\n`
        ),
      level
    )
  )
  await new Promise<void>((resolve) => process.once("SIGINT", () => resolve()))
  for (const stop of stops) stop()
  return 0
}

// --- Respaldos --------------------------------------------------------------------

const backupsDir = () => path.join(mayoHome(), "backups")
const KEEP_BACKUPS = 10

/** Copia config, datos y servidor a <home>/backups/<fecha>. Las bases SQLite con VACUUM INTO. */
export function backup(label?: string): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)
  const target = path.join(
    backupsDir(),
    label ? `${stamp}-${label.replace(/[^\w-]/g, "")}` : stamp
  )
  mkdirSync(target, { recursive: true })
  if (detectPlatform() !== "windows") chmodSync(backupsDir(), 0o700)
  const home = mayoHome()
  const copy = (relative: string) => {
    const from = path.join(home, relative)
    if (!existsSync(from)) return
    cpSync(from, path.join(target, relative), {
      recursive: true,
      // Las bases se copian aparte (en caliente, una copia simple puede salir rota).
      filter: (source) => !/\.(db|db-wal|db-shm)$/.test(source)
    })
  }
  for (const item of ["config.json", "AGENTS.md", "data", "server", "profiles"])
    copy(item)
  for (const db of findDatabases(home)) {
    const out = path.join(target, path.relative(home, db))
    mkdirSync(path.dirname(out), { recursive: true })
    const source = new DatabaseSync(db)
    try {
      source.exec(`VACUUM INTO '${out.replace(/'/g, "''")}'`)
    } finally {
      source.close()
    }
  }
  // Solo las últimas.
  const all = readdirSync(backupsDir()).sort()
  for (const old of all.slice(0, Math.max(0, all.length - KEEP_BACKUPS))) {
    rmSync(path.join(backupsDir(), old), { recursive: true, force: true })
  }
  log("serve", "info", `respaldo en ${target}`)
  return target
}

function findDatabases(dir: string, depth = 0): string[] {
  if (depth > 5 || !existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === "backups" || entry.name === "node_modules") return []
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return findDatabases(full, depth + 1)
    return entry.isFile() && entry.name.endsWith(".db") ? [full] : []
  })
}

export function backupCommand(sub: string | undefined, label?: string) {
  if (sub === "list") {
    if (!existsSync(backupsDir())) return print("Sin respaldos todavía.")
    return print(readdirSync(backupsDir()).sort().reverse().join("\n"))
  }
  try {
    const target = backup(label)
    return print(
      [
        `Respaldo listo: ${target}`,
        "Lleva tus conversaciones, la configuración y la llave del servidor: guárdalo con cuidado.",
        "Las claves de los proveedores siguen en el llavero del sistema (no van aquí)."
      ].join("\n")
    )
  } catch (error) {
    return fail(`No pude respaldar: ${(error as Error).message}`)
  }
}

/** Vuelve a un respaldo. Sin `apply` solo dice qué haría. */
export async function restoreCommand(name: string | undefined, apply: boolean) {
  if (!name)
    return fail("mayo restore <respaldo> [--apply] (mira mayo backup list)")
  const source = path.isAbsolute(name) ? name : path.join(backupsDir(), name)
  if (!existsSync(source) || !statSync(source).isDirectory())
    return fail(`No encontré ${source}.`)
  const items = readdirSync(source)
  const plan = [
    `Volvería a ${source}:`,
    ...items.map((item) => `  reemplaza ${path.join(mayoHome(), item)}`),
    "  (antes guarda un respaldo de lo de ahora)"
  ]
  if (!apply) return print([...plan, "", "Para hacerlo: --apply"].join("\n"))
  const status = await localAdmin().status()
  if (status.reachable)
    return fail("mayo serve está corriendo: detenlo antes de restaurar.")
  const safety = backup("antes-de-restaurar")
  for (const item of items) {
    rmSync(path.join(mayoHome(), item), { recursive: true, force: true })
    cpSync(path.join(source, item), path.join(mayoHome(), item), {
      recursive: true
    })
  }
  return print(`Restaurado. Lo de antes quedó en ${safety}.`)
}

// --- Servicio del sistema ---------------------------------------------------------

const SERVICE_PARTS = ["serve", "gateway"] as const
type ServicePart = (typeof SERVICE_PARTS)[number]
const serviceName = (part: ServicePart) => `mayo-${part}`

/** El comando que corre el servicio: este mismo `mayo` con `supervise`. */
function serviceCommand(part: ServicePart) {
  const script = process.argv[1] ?? ""
  return { node: process.execPath, args: [script, "supervise", part] }
}

export function serviceCommandLine(
  sub: string | undefined,
  part: string | undefined
): number {
  const which = (part ?? "serve") as ServicePart
  if (!SERVICE_PARTS.includes(which))
    return fail("mayo service install|status|uninstall [serve|gateway]")
  const platform = detectPlatform()
  const { node, args } = serviceCommand(which)
  const name = serviceName(which)
  try {
    if (sub === "install") {
      if (platform === "windows") {
        // Al iniciar sesión, sin permisos de administrador.
        const run = [node, ...args].map((item) => `"${item}"`).join(" ")
        execFileSync("schtasks", [
          "/Create",
          "/SC",
          "ONLOGON",
          "/TN",
          name,
          "/TR",
          run,
          "/RL",
          "LIMITED",
          "/F"
        ])
      } else if (platform === "macos") {
        const plist = path.join(
          os.homedir(),
          "Library",
          "LaunchAgents",
          `com.mayo.${which}.plist`
        )
        mkdirSync(path.dirname(plist), { recursive: true })
        writeFileSync(
          plist,
          `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.mayo.${which}</string>
  <key>ProgramArguments</key><array>${[node, ...args].map((item) => `<string>${item}</string>`).join("")}</array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
</dict></plist>
`
        )
        execFileSync("launchctl", ["load", "-w", plist])
      } else {
        const unit = path.join(
          os.homedir(),
          ".config",
          "systemd",
          "user",
          `${name}.service`
        )
        mkdirSync(path.dirname(unit), { recursive: true })
        writeFileSync(
          unit,
          `[Unit]
Description=mayo ${which}
After=network-online.target

[Service]
ExecStart=${[node, ...args].map((item) => `"${item}"`).join(" ")}
Restart=always
RestartSec=5
# 78: la configuración está mal; reiniciar no lo arregla.
RestartPreventExitStatus=78

[Install]
WantedBy=default.target
`
        )
        execFileSync("systemctl", ["--user", "daemon-reload"])
        execFileSync("systemctl", [
          "--user",
          "enable",
          "--now",
          `${name}.service`
        ])
      }
      return print(
        `Listo: ${name} arranca con el equipo y vuelve si se cae. Míralo con mayo service status ${which}.`
      )
    }
    if (sub === "uninstall") {
      if (platform === "windows")
        execFileSync("schtasks", ["/Delete", "/TN", name, "/F"])
      else if (platform === "macos") {
        const plist = path.join(
          os.homedir(),
          "Library",
          "LaunchAgents",
          `com.mayo.${which}.plist`
        )
        execFileSync("launchctl", ["unload", "-w", plist])
        rmSync(plist, { force: true })
      } else {
        execFileSync("systemctl", [
          "--user",
          "disable",
          "--now",
          `${name}.service`
        ])
        rmSync(
          path.join(
            os.homedir(),
            ".config",
            "systemd",
            "user",
            `${name}.service`
          ),
          { force: true }
        )
      }
      return print(`Quité ${name}.`)
    }
    if (sub === "status") {
      const output =
        platform === "windows"
          ? execFileSync("schtasks", ["/Query", "/TN", name, "/FO", "LIST"], {
              encoding: "utf8"
            })
          : platform === "macos"
            ? execFileSync("launchctl", ["list", `com.mayo.${which}`], {
                encoding: "utf8"
              })
            : execFileSync(
                "systemctl",
                ["--user", "status", `${name}.service`, "--no-pager"],
                { encoding: "utf8" }
              )
      return print(output.trim())
    }
  } catch (error) {
    const detail =
      (error as { stderr?: Buffer }).stderr?.toString().trim() ||
      (error as Error).message
    return fail(`No se pudo (${platform}): ${detail}`)
  }
  return fail("mayo service install|status|uninstall [serve|gateway]")
}

/**
 * `mayo supervise serve`: corre la parte y la vuelve a arrancar si se cae
 * (esperando cada vez más). Sale si termina bien (0) o si la configuración
 * está mal (78). Si se cae 5 veces en un minuto, espera un minuto entero.
 */
export async function supervise(part: string | undefined): Promise<number> {
  const which = part as ServicePart
  if (!SERVICE_PARTS.includes(which))
    return fail("mayo supervise serve|gateway")
  const script = process.argv[1] ?? ""
  const crashes: number[] = []
  let stopping = false
  let child: ReturnType<typeof spawn> | null = null
  const stop = () => {
    stopping = true
    child?.kill("SIGTERM")
  }
  process.once("SIGINT", stop)
  process.once("SIGTERM", stop)
  while (!stopping) {
    log(which, "info", "supervise: arrancando")
    child = spawn(process.execPath, [script, which], { stdio: "inherit" })
    const code = await new Promise<number>((resolve) =>
      child!.once("exit", (value) => resolve(value ?? 1))
    )
    if (stopping || code === 0) return 0
    if (code === 78) {
      log(
        which,
        "error",
        "supervise: la configuración está mal (78); no reinicio"
      )
      return 78
    }
    const now = Date.now()
    crashes.push(now)
    while (crashes.length && now - crashes[0]! > 60_000) crashes.shift()
    const wait =
      crashes.length >= 5
        ? 60_000
        : Math.min(30_000, 1000 * 2 ** crashes.length)
    log(
      which,
      "warn",
      `supervise: salió con ${code}; vuelvo en ${wait / 1000} s`
    )
    await new Promise((resolve) => setTimeout(resolve, wait))
  }
  return 0
}

/** /server → «a»: `mayo supervise serve` en segundo plano, suelto de la TUI. */
export function startServeInBackground() {
  const script = process.argv[1] ?? ""
  spawn(process.execPath, [script, "supervise", "serve"], {
    detached: true,
    stdio: "ignore",
    windowsHide: true
  }).unref()
}
