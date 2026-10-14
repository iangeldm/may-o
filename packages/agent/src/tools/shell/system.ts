import os from "node:os"
import { currentPlatform } from "../../platform"

/*
 * La información del equipo: lo que Node sabe (memoria, procesador, red) más
 * lo que solo el sistema sabe (versión, GPU, discos, batería, Wi-Fi), que da
 * `platform/`. Los procesos también los lista y cierra cada sistema; aquí
 * quedan los topes y que May-O no se cierre a sí mismo.
 */

export async function systemInfo() {
  const total = os.totalmem()
  const free = os.freemem()
  const cpus = os.cpus()
  let details: Record<string, unknown> = {}
  try {
    details = await currentPlatform().systemDetails()
  } catch {
    // Sin datos del sistema: el resto sirve igual.
  }
  return {
    now: new Date().toLocaleString("es-CO", {
      dateStyle: "full",
      timeStyle: "short"
    }),
    computer: os.hostname(),
    user: os.userInfo().username,
    ...details,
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

export async function listProcesses(
  sort: "cpu" | "memory",
  limit: number,
  filter?: string
) {
  const count = Math.min(Math.max(limit, 1), 50)
  return currentPlatform().processes.list(sort, count, filter)
}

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
  return currentPlatform().processes.kill({ pid, name })
}

/** A la Papelera (nunca permanente), como la tenga este sistema. */
export function sendToRecycleBin(target: string, isDirectory: boolean) {
  return currentPlatform().trash(target, isDirectory)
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
