import type { ChildProcess } from "node:child_process"
import { runProgram } from "./exec"
import type { KillResult, PlatformAdapter, ProcessInfo } from "./types"

/*
 * Lo que macOS y Linux hacen igual: la consola de la persona como login (el
 * mismo PATH que ve ella: Homebrew, nvm…), `ps` y las señales.
 */

/** $SHELL si es zsh o bash; si no, la de siempre del sistema. */
export function posixShell(fallback: string): PlatformAdapter["shell"] {
  let shell: string | null = null
  const program = () => {
    if (shell) return shell
    const own = process.env.SHELL ?? ""
    shell = /\/(zsh|bash)$/.test(own) ? own : fallback
    return shell
  }
  return {
    program,
    args: (command) => ["-lc", command],
    name: () => program().split("/").pop() ?? "",
    dialect: "posix",
    detached: true
  }
}

export function posixKillTree(child: ChildProcess) {
  if (!child.pid) return
  // `detached` le dio su propio grupo: se mata el grupo entero (npm → node → …).
  try {
    process.kill(-child.pid, "SIGKILL")
  } catch {
    child.kill("SIGKILL")
  }
}

/** `ps` con pid, %cpu, memoria y nombre (sin cabecera). */
export function parsePs(out: string): ProcessInfo[] {
  return out
    .split("\n")
    .map((line) => /^\s*(\d+)\s+([\d.]+)\s+(\d+)\s+(.+)$/.exec(line))
    .filter((match): match is RegExpExecArray => match !== null)
    .map((match) => ({
      pid: Number(match[1]),
      name: match[4].trim().split("/").pop() ?? match[4],
      cpuPercent: Number(match[2]),
      memoryMb: Math.round(Number(match[3]) / 1024)
    }))
}

export function posixProcesses(
  critical: ReadonlySet<string>
): PlatformAdapter["processes"] {
  const list = async (
    sort: "cpu" | "memory",
    limit: number,
    filter?: string
  ) => {
    const out = await runProgram("ps", ["-axo", "pid=,pcpu=,rss=,comm="])
    const needle = filter?.toLowerCase()
    return parsePs(out)
      .filter((item) => !needle || item.name.toLowerCase().includes(needle))
      .sort((a, b) =>
        sort === "memory"
          ? b.memoryMb - a.memoryMb
          : (b.cpuPercent ?? 0) - (a.cpuPercent ?? 0)
      )
      .slice(0, limit)
  }

  const kill = async ({
    pid,
    name
  }: {
    pid?: number
    name?: string
  }): Promise<KillResult> => {
    const all = await list("cpu", 10_000)
    const targets = pid
      ? all.filter((item) => item.pid === Math.floor(pid))
      : all.filter((item) => item.name.toLowerCase() === name?.toLowerCase())
    if (targets.length === 0) throw new Error("No encontré ese proceso.")
    for (const item of targets) {
      if (critical.has(item.name.toLowerCase()) || item.pid <= 1) {
        throw new Error(`«${item.name}» es parte del sistema: no lo cierro.`)
      }
      if (item.pid === process.pid || item.pid === process.ppid) {
        throw new Error("Ese proceso es May-O.")
      }
    }
    for (const item of targets) process.kill(item.pid, "SIGTERM")
    return pid
      ? { closed: targets[0].name, pid }
      : { closed: name, count: targets.length }
  }

  return { list, critical, kill }
}
