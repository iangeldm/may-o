import { execFile, spawn, spawnSync } from "node:child_process"
import { existsSync } from "node:fs"
import path from "node:path"
import { aliases } from "./exec"
import type { KillResult, PlatformAdapter, ProcessInfo } from "./types"

/*
 * Windows: PowerShell (pwsh 7 si está instalado, si no Windows PowerShell)
 * con salida en UTF-8, `taskkill` para el árbol de procesos, la Papelera de
 * .NET y las carpetas que OneDrive pudo mover.
 */

const UTF8 =
  "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8;$OutputEncoding=[System.Text.Encoding]::UTF8;$ProgressPreference='SilentlyContinue';"

let shell: string | null = null

/** pwsh si está; si no, powershell.exe (viene con Windows). */
function program() {
  if (shell) return shell
  const found = spawnSync("where.exe", ["pwsh"], { windowsHide: true })
  shell = found.status === 0 ? "pwsh" : "powershell.exe"
  return shell
}

function args(command: string) {
  return [
    "-NoProfile",
    "-NonInteractive",
    "-ExecutionPolicy",
    "Bypass",
    "-Command",
    UTF8 + command
  ]
}

/** Corre un script de PowerShell y devuelve su salida (sys_info, la Papelera). */
export function runScript(script: string, env: Record<string, string> = {}) {
  return new Promise<string>((resolve, reject) => {
    execFile(
      /*turbopackIgnore: true*/
      program(),
      args(script),
      {
        windowsHide: true,
        timeout: 30_000,
        maxBuffer: 10_000_000,
        env: { ...process.env, ...env }
      },
      (error, stdout, stderr) =>
        error
          ? reject(new Error(stderr.trim() || error.message))
          : resolve(stdout)
    )
  })
}

const INFO_SCRIPT = `
$os = Get-CimInstance Win32_OperatingSystem
$vram = @{}
Get-ItemProperty 'HKLM:\\SYSTEM\\ControlSet001\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}\\0*' -ErrorAction SilentlyContinue | ForEach-Object { if ($_.'HardwareInformation.qwMemorySize') { $vram[$_.DriverDesc] = $_.'HardwareInformation.qwMemorySize' } }
$gpu = Get-CimInstance Win32_VideoController | ForEach-Object { $bytes = if ($vram[$_.Name]) { $vram[$_.Name] } else { $_.AdapterRAM }; @{ name = $_.Name; vramGb = [math]::Round($bytes / 1GB, 1); driver = $_.DriverVersion } }
$disks = Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" | ForEach-Object { @{ drive = $_.DeviceID; label = $_.VolumeName; totalGb = [math]::Round($_.Size / 1GB, 1); freeGb = [math]::Round($_.FreeSpace / 1GB, 1) } }
$battery = Get-CimInstance Win32_Battery | Select-Object -First 1
$cs = Get-CimInstance Win32_ComputerSystem
$wifi = (netsh wlan show interfaces) -match '^\\s*SSID\\s*:' | Select-Object -First 1
@{
  windows = "$($os.Caption) $($os.Version) (compilación $($os.BuildNumber))"
  manufacturer = $cs.Manufacturer
  model = $cs.Model
  gpu = @($gpu)
  disks = @($disks)
  battery = if ($battery) { @{ percent = $battery.EstimatedChargeRemaining; charging = $battery.BatteryStatus -eq 2 } } else { $null }
  wifi = if ($wifi) { ($wifi -split ':', 2)[1].Trim() } else { $null }
  lastBoot = $os.LastBootUpTime.ToString('o')
} | ConvertTo-Json -Depth 4 -Compress
`

const PROCESS_SCRIPT = (sort: string, limit: number, filter: string) => `
$items = Get-Process ${filter ? "| Where-Object { $_.ProcessName -like $env:MAYO_FILTER }" : ""} | Sort-Object ${sort === "memory" ? "WorkingSet64" : "CPU"} -Descending | Select-Object -First ${limit}
$items | ForEach-Object { @{ pid = $_.Id; name = $_.ProcessName; cpuSeconds = [math]::Round($_.CPU, 1); memoryMb = [math]::Round($_.WorkingSet64 / 1MB); title = $_.MainWindowTitle } } | ConvertTo-Json -Compress
`

// Lo que Windows necesita para seguir vivo: nunca se cierra.
const CRITICAL = new Set([
  "system",
  "idle",
  "csrss",
  "wininit",
  "winlogon",
  "lsass",
  "services",
  "smss",
  "svchost",
  "dwm",
  "fontdrvhost",
  "registry",
  "memory compression",
  "msmpeng"
])

async function list(sort: "cpu" | "memory", limit: number, filter?: string) {
  const out = await runScript(
    PROCESS_SCRIPT(sort, limit, filter ?? ""),
    filter ? { MAYO_FILTER: `*${filter}*` } : {}
  )
  const parsed = out.trim() ? (JSON.parse(out) as unknown) : []
  return (Array.isArray(parsed) ? parsed : [parsed]) as ProcessInfo[]
}

async function kill({
  pid,
  name
}: {
  pid?: number
  name?: string
}): Promise<KillResult> {
  if (name && CRITICAL.has(name.toLowerCase().replace(/\.exe$/, ""))) {
    throw new Error(`«${name}» es parte de Windows: no lo cierro.`)
  }
  const script = pid
    ? `$p = Get-Process -Id ${Math.floor(pid)} -ErrorAction Stop; if (@(${[...CRITICAL].map((item) => `'${item}'`).join(",")}) -contains $p.ProcessName.ToLower()) { throw 'Proceso de Windows' }; Stop-Process -Id $p.Id -Force; $p.ProcessName`
    : `$ps = Get-Process -Name $env:MAYO_NAME -ErrorAction Stop; $ps | Stop-Process -Force; ($ps | Measure-Object).Count`
  const out = await runScript(
    script,
    name ? { MAYO_NAME: name.replace(/\.exe$/i, "") } : {}
  )
  return pid
    ? { closed: out.trim(), pid }
    : { closed: name, count: Number(out.trim()) || 0 }
}

/** «Escritorio», «Documentos», «Imágenes»: OneDrive pudo moverlas. */
export function windowsFolders(
  home: string,
  oneDrive: string | undefined = process.env.OneDrive,
  exists: (path: string) => boolean = existsSync
) {
  const folder = (name: string) => {
    const moved = oneDrive ? path.win32.join(oneDrive, name) : ""
    return moved && exists(moved) ? moved : path.win32.join(home, name)
  }
  return aliases(home, {
    desktop: folder("Desktop"),
    documents: folder("Documents"),
    downloads: path.win32.join(home, "Downloads"),
    pictures: folder("Pictures"),
    music: path.win32.join(home, "Music"),
    videos: path.win32.join(home, "Videos")
  })
}

export const windows: PlatformAdapter = {
  id: "windows",
  shell: {
    program,
    args,
    name: () => `PowerShell (${program().replace(/\.exe$/, "")})`,
    dialect: "powershell",
    detached: false
  },
  killTree(child) {
    if (!child.pid) return
    spawn("taskkill", ["/T", "/F", "/PID", String(child.pid)], {
      windowsHide: true
    })
  },
  async trash(target, isDirectory) {
    const method = isDirectory ? "DeleteDirectory" : "DeleteFile"
    await runScript(
      `Add-Type -AssemblyName Microsoft.VisualBasic; [Microsoft.VisualBasic.FileIO.FileSystem]::${method}($env:MAYO_TARGET, 'OnlyErrorDialogs', 'SendToRecycleBin')`,
      { MAYO_TARGET: target }
    )
  },
  processes: { list, critical: CRITICAL, kill },
  paths: {
    flavor: "windows",
    caseInsensitive: true,
    systemRoot: () => process.env.SystemRoot ?? "C:\\Windows",
    knownFolders: (home) => windowsFolders(home)
  },
  async systemDetails() {
    return JSON.parse(await runScript(INFO_SCRIPT)) as Record<string, unknown>
  }
}
