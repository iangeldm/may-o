// Idea de opencode (snapshot/index.ts) y hermes-agent (tools/checkpoint_manager.py), ambos MIT.
import { execFile } from "node:child_process"
import { createHash } from "node:crypto"
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from "node:fs"
import path from "node:path"
import { promisify } from "node:util"

/*
 * Deshacer en repositorios git sin tocar el repo de la persona: un "shadow
 * git" aparte (<dataDir>/snapshots/<proyecto>, su propio --git-dir) que
 * reusa los objetos del repo con `alternates`. Al empezar cada turno se toma
 * una foto (`write-tree`) y se puede volver a cualquiera (revert) y regresar
 * (unrevert). Las carpetas que no son repos siguen con checkpoints.ts.
 */

const run = promisify(execFile)

export interface GitSnapshot {
  hash: string
  /** Archivos distintos de la foto anterior (para la línea de tiempo). */
  files: string[]
}

export function isGitRepo(workspace: string | null): workspace is string {
  return Boolean(workspace && existsSync(path.join(workspace, ".git")))
}

export class ShadowGit {
  readonly gitDir: string

  constructor(
    dataDir: string,
    readonly workspace: string
  ) {
    const id = createHash("sha1")
      .update(path.resolve(workspace).toLowerCase())
      .digest("hex")
      .slice(0, 16)
    this.gitDir = path.join(dataDir, "snapshots", id)
  }

  /** Crea el shadow git la primera vez. */
  async ensure() {
    if (existsSync(path.join(this.gitDir, "HEAD"))) return
    mkdirSync(this.gitDir, { recursive: true })
    await this.git(["init", "--quiet"])
    await this.git(["config", "core.autocrlf", "false"])
    await this.git(["config", "core.longpaths", "true"])
    const objects = objectsDir(this.workspace)
    if (objects) {
      mkdirSync(path.join(this.gitDir, "objects", "info"), { recursive: true })
      writeFileSync(
        path.join(this.gitDir, "objects", "info", "alternates"),
        `${objects}\n`
      )
    }
    // Lo que el repo ignora también se ignora aquí (y nunca .git).
    mkdirSync(path.join(this.gitDir, "info"), { recursive: true })
    writeFileSync(
      path.join(this.gitDir, "info", "exclude"),
      ".git\nnode_modules\n.next\ndist\nbuild\n"
    )
  }

  /** Foto del estado actual (respeta .gitignore). */
  async snapshot(previous?: string): Promise<GitSnapshot> {
    await this.ensure()
    await this.git(["add", "--all", "."])
    const { stdout } = await this.git(["write-tree"])
    const hash = stdout.trim()
    const files = previous ? await this.changed(previous, hash) : []
    return { hash, files }
  }

  /** Archivos que cambian entre dos fotos. */
  async changed(from: string, to: string): Promise<string[]> {
    if (from === to) return []
    const { stdout } = await this.git(["diff", "--name-only", from, to])
    return stdout
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
  }

  /**
   * Vuelve la carpeta a una foto: restaura lo que cambió y quita lo que se
   * creó después. Devuelve la foto de cómo estaba (para regresar).
   */
  async restore(hash: string): Promise<{ undo: string; files: string[] }> {
    const current = await this.snapshot()
    const files = await this.changed(hash, current.hash)
    const { stdout: added } = await this.git([
      "diff",
      "--name-only",
      "--diff-filter=A",
      hash,
      current.hash
    ])
    await this.git(["read-tree", hash])
    await this.git(["checkout-index", "--all", "--force"])
    for (const file of added
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)) {
      const full = path.join(this.workspace, file)
      if (full.startsWith(path.resolve(this.workspace))) {
        rmSync(full, { force: true })
      }
    }
    return { undo: current.hash, files }
  }

  private git(args: string[]) {
    return run(
      "git",
      ["--git-dir", this.gitDir, "--work-tree", this.workspace, ...args],
      {
        cwd: this.workspace,
        windowsHide: true,
        maxBuffer: 20 * 1024 * 1024,
        timeout: 60_000
      }
    )
  }
}

/**
 * Los objetos del repo de la carpeta. En un worktree `.git` es un archivo
 * (`gitdir: …/.git/worktrees/<nombre>`) y los objetos están en el repo común.
 */
function objectsDir(workspace: string): string | null {
  const dotGit = path.join(workspace, ".git")
  try {
    if (statSync(dotGit).isDirectory()) {
      const objects = path.join(dotGit, "objects")
      return existsSync(objects) ? objects : null
    }
    const pointer = /^gitdir:\s*(.+)$/m.exec(readFileSync(dotGit, "utf8"))
    if (!pointer) return null
    const gitDir = path.resolve(workspace, pointer[1].trim())
    const common = path.join(gitDir, "commondir")
    const root = existsSync(common)
      ? path.resolve(gitDir, readFileSync(common, "utf8").trim())
      : gitDir
    const objects = path.join(root, "objects")
    return existsSync(objects) ? objects : null
  } catch {
    return null
  }
}
