import os from "node:os"
import "server-only"
import { runScript } from "./shell"

/*
 * La información del equipo: lo que Node sabe (memoria, procesador, red) más
 * lo que solo Windows sabe (versión, GPU, discos, batería, Wi-Fi), con un
 * script de PowerShell que devuelve JSON.
 */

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

export async function systemInfo() {
  const total = os.totalmem()
  const free = os.freemem()
  const cpus = os.cpus()
  let windows: Record<string, unknown> = {}
  try {
    windows = JSON.parse(await runScript(INFO_SCRIPT)) as Record<
      string,
      unknown
    >
  } catch {}
  return {
    now: new Date().toLocaleString("es-CO", {
      dateStyle: "full",
      timeStyle: "short"
    }),
    computer: os.hostname(),
    user: os.userInfo().username,
    ...windows,
    cpu: {
      model: cpus[0]?.model.trim(),
      cores: cpus.length,
      loadPercent: await sampleCpu()
    },
    memory: {
      totalGb: round(total / 1024 ** 3),
      freeGb: round(free / 1024 ** 3),
      usedPercent: Math.round(((total - free) / total) * 100)
    },
    uptimeHours: round(os.uptime() / 3600),
    network: Object.entries(os.networkInterfaces()).flatMap(([name, items]) =>
      (items ?? [])
        .filter((item) => !item.internal && item.family === "IPv4")
        .map((item) => ({ name, ip: item.address }))
    )
  }
}

const PROCESS_SCRIPT = (sort: string, limit: number, filter: string) => `
$items = Get-Process ${filter ? "| Where-Object { $_.ProcessName -like $env:MAYO_FILTER }" : ""} | Sort-Object ${sort === "memory" ? "WorkingSet64" : "CPU"} -Descending | Select-Object -First ${limit}
$items | ForEach-Object { @{ pid = $_.Id; name = $_.ProcessName; cpuSeconds = [math]::Round($_.CPU, 1); memoryMb = [math]::Round($_.WorkingSet64 / 1MB); title = $_.MainWindowTitle } } | ConvertTo-Json -Compress
`

export async function listProcesses(
  sort: "cpu" | "memory",
  limit: number,
  filter?: string
) {
  const out = await runScript(
    PROCESS_SCRIPT(sort, Math.min(Math.max(limit, 1), 50), filter ?? ""),
    filter ? { MAYO_FILTER: `*${filter}*` } : {}
  )
  const parsed = out.trim() ? (JSON.parse(out) as unknown) : []
  return Array.isArray(parsed) ? parsed : [parsed]
}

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

export async function killProcess({
  pid,
  name
}: {
  pid?: number
  name?: string
}) {
  if (!pid && !name)
    throw new Error("Dime el número (pid) o el nombre del proceso.")
  if (pid === process.pid || pid === process.ppid) {
    throw new Error("Ese proceso es May-O.")
  }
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

/** A la Papelera (nunca permanente), con el diálogo de errores de Windows. */
export async function sendToRecycleBin(target: string, isDirectory: boolean) {
  const method = isDirectory ? "DeleteDirectory" : "DeleteFile"
  await runScript(
    `Add-Type -AssemblyName Microsoft.VisualBasic; [Microsoft.VisualBasic.FileIO.FileSystem]::${method}($env:MAYO_TARGET, 'OnlyErrorDialogs', 'SendToRecycleBin')`,
    { MAYO_TARGET: target }
  )
}

async function sampleCpu() {
  const read = () =>
    os.cpus().reduce(
      (sum, cpu) => {
        const times = Object.values(cpu.times).reduce((a, b) => a + b, 0)
        return { idle: sum.idle + cpu.times.idle, total: sum.total + times }
      },
      { idle: 0, total: 0 }
    )
  const start = read()
  await new Promise((resolve) => setTimeout(resolve, 300))
  const end = read()
  const total = end.total - start.total
  return total ? Math.round((1 - (end.idle - start.idle) / total) * 100) : null
}

function round(value: number) {
  return Math.round(value * 10) / 10
}
