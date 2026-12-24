import { execFile } from "node:child_process"
import { createHash, randomBytes } from "node:crypto"
import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { stopLspIn } from "../lsp/manager"

/*
 * Un git worktree por conversación: el agente trabaja en una carpeta aparte
 * (~/.mayo/worktrees/<repo>/<nombre>) con su propia rama `mayo/<nombre>`,
 * sin tocar la carpeta del proyecto. Al terminar, sus cambios se traen a la
 * carpeta del proyecto como cambios sin commit (`applyWorktree`) o se queda
 * la rama para mezclarla como cualquier otra.
 */

const TIMEOUT_MS = 60_000
const BRANCH_PREFIX = "mayo/"

export interface Worktree {
  /** La carpeta del worktree (fuera del proyecto). */
  folder: string
  /** Su rama, `mayo/<nombre>`. */
  branch: string
  /** El commit del que salió: lo que se trae es lo distinto de él. */
  base: string
  /** La carpeta del proyecto (el repo de la persona). */
  repo: string
}

/** Donde viven los worktrees de May-O si la cara no dice otra cosa. */
export function defaultWorktreeRoot(): string {
  return path.join(os.homedir(), ".mayo", "worktrees")
}

/**
 * Crea el worktree desde el HEAD del repo, con una rama nueva. `name` (el
 * título de la conversación, por ejemplo) da el nombre legible.
 */
export async function createWorktree(input: {
  repo: string
  root: string
  name: string
}): Promise<Worktree> {
  const repo = path.resolve(input.repo)
  const base = (
    await git(repo, ["rev-parse", "--verify", "HEAD"]).catch(() => "")
  ).trim()
  if (!base) {
    throw new Error("El repo no tiene commits todavía: haz el primero.")
  }
  const slug = `${slugify(input.name) || "sesion"}-${randomBytes(2).toString("hex")}`
  const branch = `${BRANCH_PREFIX}${slug}`
  const folder = path.join(input.root, repoKey(repo), slug)
  mkdirSync(path.dirname(folder), { recursive: true })
  await git(repo, ["worktree", "add", "-b", branch, folder, base])
  return { folder, branch, base, repo }
}

/** Lo que traería `applyWorktree`: los archivos distintos del commit base. */
export async function worktreeChanges(
  worktree: Worktree
): Promise<{ files: string[]; commits: number }> {
  const tree = await currentTree(worktree.folder)
  const [names, count] = await Promise.all([
    git(worktree.folder, ["diff", "--name-only", worktree.base, tree]),
    git(worktree.folder, ["rev-list", "--count", `${worktree.base}..HEAD`])
  ])
  return { files: lines(names), commits: Number(count.trim()) || 0 }
}

/**
 * Trae a la carpeta del proyecto todo lo que cambió en el worktree desde su
 * base (commits y cambios sin commit, archivos nuevos incluidos) como cambios
 * sin commit. Todo o nada: si algo choca con lo que hay en el proyecto, no
 * cambia nada y dice qué.
 */
export async function applyWorktree(
  worktree: Worktree
): Promise<{ files: string[] }> {
  const tree = await currentTree(worktree.folder)
  const patch = await git(worktree.folder, [
    "diff",
    "--binary",
    "--full-index",
    worktree.base,
    tree
  ])
  if (!patch.trim()) return { files: [] }
  const files = lines(
    await git(worktree.folder, ["diff", "--name-only", worktree.base, tree])
  )
  try {
    await git(worktree.repo, ["apply", "--check", "--binary", "-"], patch)
  } catch (error) {
    throw new Error(
      `No se pudieron traer los cambios: chocan con lo que hay en el proyecto. ${firstLines(error)}`,
      { cause: error }
    )
  }
  await git(worktree.repo, ["apply", "--binary", "-"], patch)
  return { files }
}

/**
 * Quita el worktree. Sin `force`, solo si no tiene cambios sin commit (si
 * tiene, no toca nada: `removed: false`). La rama se borra si no tiene
 * commits propios; si los tiene, se queda (`branchKept`).
 */
export async function removeWorktree(
  worktree: Worktree,
  options: { force?: boolean } = {}
): Promise<{ removed: boolean; branchKept: boolean }> {
  if (existsSync(worktree.folder)) {
    if (!options.force) {
      const status = await git(worktree.folder, [
        "status",
        "--porcelain",
        "--untracked-files=all"
      ]).catch(() => "")
      if (status.trim()) return { removed: false, branchKept: true }
    }
    await stopLspIn(worktree.folder)
    await deleteFolder(worktree)
  }
  await git(worktree.repo, ["worktree", "prune"]).catch(() => "")
  const ahead = await git(worktree.repo, [
    "rev-list",
    "--count",
    `${worktree.base}..${worktree.branch}`
  ]).catch(() => "")
  const branchKept = ahead === "" || Number(ahead.trim()) > 0
  if (!branchKept) {
    await git(worktree.repo, ["branch", "-D", worktree.branch]).catch(() => "")
  }
  return { removed: true, branchKept }
}

/**
 * `git worktree remove`, con reintentos: en Windows una carpeta que un
 * proceso acaba de usar (un `git status`, un servidor que cierra) queda
 * ocupada un instante. Si git ya no la reconoce, se borra a mano.
 */
async function deleteFolder(worktree: Worktree) {
  const { folder } = worktree
  for (let attempt = 1; ; attempt++) {
    try {
      await git(worktree.repo, ["worktree", "remove", "--force", folder])
      return
    } catch {
      if (!existsSync(folder)) return
    }
    try {
      rmSync(folder, {
        recursive: true,
        force: true,
        maxRetries: 3,
        retryDelay: 200
      })
      return
    } catch {
      if (attempt >= 3) {
        throw new Error(
          `No se pudo borrar ${folder}: algo la tiene abierta (una terminal, un editor…). Ciérralo y vuelve a intentar.`
        )
      }
      await new Promise((resolve) => setTimeout(resolve, 500))
    }
  }
}

/** El árbol de cómo está la carpeta ahora, sin tocar su índice. */
async function currentTree(folder: string): Promise<string> {
  const dir = mkdtempSync(path.join(os.tmpdir(), "mayo-wt-"))
  const env = { GIT_INDEX_FILE: path.join(dir, "index") }
  try {
    await git(folder, ["read-tree", "HEAD"], undefined, env)
    await git(folder, ["add", "--all", "."], undefined, env)
    return (await git(folder, ["write-tree"], undefined, env)).trim()
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** `<nombre del repo>-<hash corto de su ruta>`: dos repos homónimos no chocan. */
function repoKey(repo: string) {
  const hash = createHash("sha1")
    .update(repo.toLowerCase())
    .digest("hex")
    .slice(0, 6)
  return `${slugify(path.basename(repo)) || "repo"}-${hash}`
}

/** Minúsculas, sin tildes, solo letras, números y guiones (vale para rama y carpeta). */
export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "")
}

function lines(text: string) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
}

function firstLines(error: unknown) {
  const text = error instanceof Error ? error.message : String(error)
  return text.split("\n").slice(0, 4).join(" ").trim()
}

function git(
  cwd: string,
  args: string[],
  input?: string,
  env?: Record<string, string>
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      "git",
      ["-c", "core.quotepath=false", "-c", "core.fsmonitor=false", ...args],
      {
        cwd,
        timeout: TIMEOUT_MS,
        windowsHide: true,
        maxBuffer: 64 * 1024 * 1024,
        env: {
          ...process.env,
          GIT_TERMINAL_PROMPT: "0",
          LC_ALL: "C",
          ...env
        }
      },
      (error, stdout, stderr) => {
        if (error) reject(new Error(stderr.trim() || error.message))
        else resolve(stdout)
      }
    )
    if (input !== undefined) child.stdin?.end(input)
  })
}
