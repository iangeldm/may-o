import { execFile } from "node:child_process"
import { open } from "node:fs/promises"
import path from "node:path"
import "server-only"
import type { WorkGitStatus } from "../types"

const TIMEOUT_MS = 4000
// Las líneas de los archivos nuevos cuentan como "+", hasta un tope razonable.
const MAX_UNTRACKED_FILES = 100
const MAX_UNTRACKED_BYTES = 512 * 1024

/**
 * La rama y los cambios sin commit de la carpeta de un proyecto (`null` si no
 * es un repo de git o git no está). Solo lee: sin locks opcionales.
 */
export async function readGitStatus(
  folder: string
): Promise<WorkGitStatus | null> {
  const status = await git(folder, [
    "status",
    "--porcelain=v2",
    "--branch",
    "--untracked-files=all"
  ])
  if (status === null) return null

  let branch: string | null = null
  let commit: string | null = null
  let ahead = 0
  let behind = 0
  let files = 0
  const untracked: string[] = []
  for (const line of status.split("\n")) {
    if (line.startsWith("# branch.head ")) {
      const head = line.slice(14).trim()
      branch = head === "(detached)" ? null : head
    } else if (line.startsWith("# branch.oid ")) {
      const oid = line.slice(13).trim()
      commit = oid === "(initial)" ? null : oid.slice(0, 7)
    } else if (line.startsWith("# branch.ab ")) {
      const [plus, minus] = line.slice(12).trim().split(" ")
      ahead = Math.abs(Number(plus)) || 0
      behind = Math.abs(Number(minus)) || 0
    } else if (/^[12u] /.test(line)) {
      files++
    } else if (line.startsWith("? ")) {
      files++
      untracked.push(line.slice(2))
    }
  }

  // Contra HEAD: lo preparado y lo no preparado juntos (sin commits, nada).
  const numstat = commit
    ? ((await git(folder, ["diff", "--numstat", "HEAD"])) ?? "")
    : ""
  let added = 0
  let removed = 0
  for (const line of numstat.split("\n")) {
    const [plus, minus] = line.split("\t")
    added += Number(plus) || 0
    removed += Number(minus) || 0
  }
  added += await countLines(folder, untracked.slice(0, MAX_UNTRACKED_FILES))

  return { branch, commit, ahead, behind, files, added, removed }
}

function git(folder: string, args: string[]): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(
      "git",
      ["-c", "core.quotepath=false", ...args],
      {
        cwd: folder,
        timeout: TIMEOUT_MS,
        windowsHide: true,
        maxBuffer: 4 * 1024 * 1024,
        env: { ...process.env, GIT_OPTIONAL_LOCKS: "0", LC_ALL: "C" }
      },
      (error, stdout) => resolve(error ? null : stdout)
    )
  })
}

/** Las líneas de los archivos nuevos (los binarios y los grandes no cuentan). */
async function countLines(folder: string, files: string[]): Promise<number> {
  const counts = await Promise.all(
    files.map(async (file) => {
      const handle = await open(path.join(folder, file), "r").catch(() => null)
      if (!handle) return 0
      try {
        const { size } = await handle.stat()
        if (size === 0 || size > MAX_UNTRACKED_BYTES) return 0
        const buffer = Buffer.alloc(size)
        await handle.read(buffer, 0, size, 0)
        if (buffer.includes(0)) return 0
        let lines = 0
        for (const byte of buffer) if (byte === 10) lines++
        return buffer[size - 1] === 10 ? lines : lines + 1
      } finally {
        await handle.close()
      }
    })
  )
  return counts.reduce((sum, count) => sum + count, 0)
}
