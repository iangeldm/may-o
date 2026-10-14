import { app, shell } from "electron"
import { execFile, spawn } from "node:child_process"
import { existsSync } from "node:fs"
import { stat } from "node:fs/promises"
import path from "node:path"
import type { OpenInApp } from "../src/features/desktop/types"

/*
 * «Abrir en…» de Work (como el de opencode): los editores, terminales y el
 * Explorador que este equipo tiene instalados. Se buscan una vez (rutas
 * conocidas y, si no, `where`) y se abren sin shell: el ejecutable + la carpeta.
 */

interface Candidate {
  id: string
  label: string
  kind: OpenInApp["kind"]
  /** Rutas típicas del .exe (con variables de entorno ya resueltas). */
  paths: string[]
  /** El nombre en el PATH (`where`), si lo hay. */
  command?: string
  /** Los argumentos para abrir la carpeta (por defecto, la carpeta sola). */
  args?: (folder: string) => string[]
}

interface Found {
  app: OpenInApp
  exe: string
  args: (folder: string) => string[]
}

const local = process.env.LOCALAPPDATA ?? ""
const programs = process.env.ProgramFiles ?? "C:\\Program Files"
const programsX86 =
  process.env["ProgramFiles(x86)"] ?? "C:\\Program Files (x86)"
const windows = process.env.SystemRoot ?? "C:\\Windows"

const CANDIDATES: Candidate[] = [
  {
    id: "vscode",
    label: "VS Code",
    kind: "editor",
    paths: [
      path.join(local, "Programs", "Microsoft VS Code", "Code.exe"),
      path.join(programs, "Microsoft VS Code", "Code.exe")
    ],
    command: "code"
  },
  {
    id: "vscode-insiders",
    label: "VS Code Insiders",
    kind: "editor",
    paths: [
      path.join(
        local,
        "Programs",
        "Microsoft VS Code Insiders",
        "Code - Insiders.exe"
      ),
      path.join(programs, "Microsoft VS Code Insiders", "Code - Insiders.exe")
    ]
  },
  {
    id: "cursor",
    label: "Cursor",
    kind: "editor",
    paths: [path.join(local, "Programs", "cursor", "Cursor.exe")],
    command: "cursor"
  },
  {
    id: "windsurf",
    label: "Windsurf",
    kind: "editor",
    paths: [path.join(local, "Programs", "Windsurf", "Windsurf.exe")],
    command: "windsurf"
  },
  {
    id: "antigravity",
    label: "Antigravity",
    kind: "editor",
    paths: [path.join(local, "Programs", "Antigravity", "Antigravity.exe")]
  },
  {
    id: "zed",
    label: "Zed",
    kind: "editor",
    paths: [path.join(local, "Programs", "Zed", "Zed.exe")],
    command: "zed"
  },
  {
    id: "vscodium",
    label: "VSCodium",
    kind: "editor",
    paths: [
      path.join(local, "Programs", "VSCodium", "VSCodium.exe"),
      path.join(programs, "VSCodium", "VSCodium.exe")
    ]
  },
  {
    id: "sublime-text",
    label: "Sublime Text",
    kind: "editor",
    paths: [path.join(programs, "Sublime Text", "sublime_text.exe")]
  },
  {
    id: "windows-terminal",
    label: "Terminal",
    kind: "terminal",
    paths: [path.join(local, "Microsoft", "WindowsApps", "wt.exe")],
    command: "wt",
    args: (folder) => ["-d", folder]
  },
  {
    id: "pwsh",
    label: "PowerShell 7",
    kind: "terminal",
    paths: [path.join(programs, "PowerShell", "7", "pwsh.exe")],
    args: () => ["-NoExit"]
  },
  {
    id: "powershell",
    label: "Windows PowerShell",
    kind: "terminal",
    paths: [
      path.join(
        windows,
        "System32",
        "WindowsPowerShell",
        "v1.0",
        "powershell.exe"
      )
    ],
    args: () => ["-NoExit"]
  },
  {
    id: "git-bash",
    label: "Git Bash",
    kind: "terminal",
    paths: [
      path.join(programs, "Git", "git-bash.exe"),
      path.join(programsX86, "Git", "git-bash.exe"),
      path.join(local, "Programs", "Git", "git-bash.exe")
    ],
    args: (folder) => [`--cd=${folder}`]
  },
  {
    id: "github-desktop",
    label: "GitHub Desktop",
    kind: "git",
    paths: [path.join(local, "GitHubDesktop", "GitHubDesktop.exe")]
  }
]

const EXPLORER: OpenInApp = {
  id: "explorer",
  label: "Explorador de archivos",
  kind: "explorer",
  icon: null
}

export interface OpenIn {
  /** Lo instalado (el Explorador siempre), con el ícono de cada app. */
  list: () => Promise<OpenInApp[]>
  open: (
    id: unknown,
    folder: unknown
  ) => Promise<{ ok: true } | { ok: false; error: string }>
}

export function createOpenIn(): OpenIn {
  let found: Promise<Found[]> | null = null
  const detect = () => (found ??= findInstalled())

  return {
    async list() {
      if (process.platform !== "win32") return [EXPLORER]
      const apps = await detect()
      return [...apps.map((item) => item.app), EXPLORER]
    },

    async open(id, folder) {
      if (typeof folder !== "string" || !path.isAbsolute(folder)) {
        return { ok: false, error: "Carpeta no válida." }
      }
      const isFolder = await stat(folder)
        .then((info) => info.isDirectory())
        .catch(() => false)
      if (!isFolder) return { ok: false, error: "Esa carpeta ya no existe." }

      if (id === EXPLORER.id) {
        const error = await shell.openPath(folder)
        return error ? { ok: false, error } : { ok: true }
      }
      const target = (await detect()).find((item) => item.app.id === id)
      if (!target) return { ok: false, error: "Esa app no está instalada." }
      try {
        const child = spawn(target.exe, target.args(folder), {
          cwd: folder,
          detached: true,
          stdio: "ignore",
          windowsHide: false
        })
        child.on("error", () => {})
        child.unref()
        return { ok: true }
      } catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : "No se pudo abrir."
        }
      }
    }
  }
}

async function findInstalled(): Promise<Found[]> {
  const results = await Promise.all(
    CANDIDATES.map(async (candidate): Promise<Found | null> => {
      const exe =
        candidate.paths.find((file) => file && existsSync(file)) ??
        (candidate.command ? await whereExe(candidate.command) : null)
      if (!exe) return null
      return {
        exe,
        args: candidate.args ?? ((folder) => [folder]),
        app: {
          id: candidate.id,
          label: candidate.label,
          kind: candidate.kind,
          icon: await iconOf(exe)
        }
      }
    })
  )
  return results.filter((item): item is Found => item !== null)
}

/**
 * El .exe de un comando del PATH. `code`/`cursor` son un .cmd en `bin\`: el
 * .exe de verdad está una carpeta arriba (abrirlo no necesita shell).
 */
function whereExe(command: string): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(
      "where",
      [command],
      { timeout: 3000, windowsHide: true },
      (error, stdout) => {
        if (error) return resolve(null)
        const lines = stdout
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean)
        const exe = lines.find((line) => line.toLowerCase().endsWith(".exe"))
        if (exe) return resolve(exe)
        for (const line of lines) {
          const dir = path.dirname(path.dirname(line))
          const name = `${path.basename(line, path.extname(line))}.exe`
          const sibling = [name, name[0].toUpperCase() + name.slice(1)]
            .map((file) => path.join(dir, file))
            .find((file) => existsSync(file))
          if (sibling) return resolve(sibling)
        }
        resolve(null)
      }
    )
  })
}

async function iconOf(exe: string): Promise<string | null> {
  try {
    const image = await app.getFileIcon(exe, { size: "small" })
    return image.isEmpty() ? null : image.toDataURL()
  } catch {
    return null
  }
}
