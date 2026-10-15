import { execFileSync } from "node:child_process"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync
} from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, beforeEach, describe, expect, it } from "vitest"
import { ShadowGit } from "./git-snapshot"
import {
  applyWorktree,
  createWorktree,
  removeWorktree,
  slugify,
  worktreeChanges
} from "./worktree"

/* Worktrees con un repo de git de verdad en una carpeta temporal. */

const base = mkdtempSync(path.join(os.tmpdir(), "mayo-worktree-"))
const root = path.join(base, "worktrees")
let repo = ""
let counter = 0
afterAll(() =>
  rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
)

const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", args, { cwd, encoding: "utf8" })
const write = (folder: string, file: string, text: string) => {
  mkdirSync(path.dirname(path.join(folder, file)), { recursive: true })
  writeFileSync(path.join(folder, file), text)
}
const read = (folder: string, file: string) =>
  readFileSync(path.join(folder, file), "utf8")
const branches = () =>
  git(repo, "branch", "--format=%(refname:short)").trim().split("\n")

beforeEach(() => {
  counter += 1
  repo = path.join(base, `r${counter}`)
  mkdirSync(repo)
  git(repo, "init", "-q")
  git(repo, "config", "user.email", "e2e@mayo.test")
  git(repo, "config", "user.name", "Prueba")
  git(repo, "config", "core.autocrlf", "false")
  write(repo, "a.txt", "uno\ndos\n")
  write(repo, "viejo.txt", "se va\n")
  git(repo, "add", ".")
  git(repo, "commit", "-qm", "inicio")
})

describe("worktrees", () => {
  it("crea una carpeta aparte con su rama mayo/…", async () => {
    const worktree = await createWorktree({
      repo,
      root,
      name: "Arregla el menú de Configuración"
    })
    expect(worktree.branch).toMatch(/^mayo\/arregla-el-menu-de-configuracion-/)
    expect(worktree.folder.startsWith(root)).toBe(true)
    expect(read(worktree.folder, "a.txt")).toBe("uno\ndos\n")
    expect(git(worktree.folder, "branch", "--show-current").trim()).toBe(
      worktree.branch
    )
    // El proyecto sigue en su rama.
    expect(git(repo, "branch", "--show-current").trim()).not.toBe(
      worktree.branch
    )
  })

  it("trae commits y cambios sin commit (también nuevos y borrados) al proyecto", async () => {
    const worktree = await createWorktree({ repo, root, name: "trabajo" })
    write(worktree.folder, "a.txt", "uno\ndos\ntres\n")
    git(worktree.folder, "commit", "-qam", "tres")
    write(worktree.folder, "src/nuevo.ts", "export const n = 1\n")
    rmSync(path.join(worktree.folder, "viejo.txt"))

    const changes = await worktreeChanges(worktree)
    expect(changes.commits).toBe(1)
    expect(changes.files.sort()).toEqual(["a.txt", "src/nuevo.ts", "viejo.txt"])

    const result = await applyWorktree(worktree)
    expect(result.files.sort()).toEqual(["a.txt", "src/nuevo.ts", "viejo.txt"])
    expect(read(repo, "a.txt")).toBe("uno\ndos\ntres\n")
    expect(read(repo, "src/nuevo.ts")).toBe("export const n = 1\n")
    expect(existsSync(path.join(repo, "viejo.txt"))).toBe(false)
    // Llegan como cambios sin commit; el índice del worktree no se tocó.
    expect(git(repo, "log", "--oneline").trim().split("\n")).toHaveLength(1)
    expect(git(worktree.folder, "diff", "--cached", "--name-only").trim()).toBe(
      ""
    )
  })

  it("no trae nada si choca con lo que hay en el proyecto", async () => {
    const worktree = await createWorktree({ repo, root, name: "choque" })
    write(worktree.folder, "a.txt", "uno\nDOS\n")
    write(worktree.folder, "otro.txt", "nuevo\n")
    write(repo, "a.txt", "uno\ndos cambiado aquí\n")

    await expect(applyWorktree(worktree)).rejects.toThrow(/chocan/)
    expect(read(repo, "a.txt")).toBe("uno\ndos cambiado aquí\n")
    expect(existsSync(path.join(repo, "otro.txt"))).toBe(false)
  })

  it("sin cambios no trae nada", async () => {
    const worktree = await createWorktree({ repo, root, name: "nada" })
    expect(await applyWorktree(worktree)).toEqual({ files: [] })
  })

  it("al quitarlo sin forzar respeta los cambios sin commit", async () => {
    const worktree = await createWorktree({ repo, root, name: "sucio" })
    write(worktree.folder, "a.txt", "cambiado\n")
    expect(await removeWorktree(worktree)).toEqual({
      removed: false,
      branchKept: true
    })
    expect(existsSync(worktree.folder)).toBe(true)

    expect(await removeWorktree(worktree, { force: true })).toEqual({
      removed: true,
      branchKept: false
    })
    expect(existsSync(worktree.folder)).toBe(false)
    expect(branches()).not.toContain(worktree.branch)
  })

  it("la rama con commits propios se queda", async () => {
    const worktree = await createWorktree({ repo, root, name: "commits" })
    write(worktree.folder, "a.txt", "cambiado\n")
    git(worktree.folder, "commit", "-qam", "cambio")
    expect(await removeWorktree(worktree)).toEqual({
      removed: true,
      branchKept: true
    })
    expect(existsSync(worktree.folder)).toBe(false)
    expect(branches()).toContain(worktree.branch)
  })

  it("un repo sin commits no puede tener worktree", async () => {
    const empty = path.join(base, `vacio${counter}`)
    mkdirSync(empty)
    git(empty, "init", "-q")
    await expect(
      createWorktree({ repo: empty, root, name: "x" })
    ).rejects.toThrow(/no tiene commits/)
  })

  it("el shadow git del worktree reusa los objetos del repo", async () => {
    const worktree = await createWorktree({ repo, root, name: "fotos" })
    const shadow = new ShadowGit(
      path.join(base, `datos${counter}`),
      worktree.folder
    )
    const first = await shadow.snapshot()
    write(worktree.folder, "a.txt", "otro\n")
    await shadow.restore(first.hash)
    expect(read(worktree.folder, "a.txt")).toBe("uno\ndos\n")
    const alternates = readFileSync(
      path.join(shadow.gitDir, "objects", "info", "alternates"),
      "utf8"
    ).trim()
    // realpath: en Windows tmpdir puede venir corto (RUNNER~1) y git lo escribe largo
    expect(realpathSync.native(alternates)).toBe(
      realpathSync.native(path.join(repo, ".git", "objects"))
    )
  })

  it("slugify deja nombres válidos para rama y carpeta", () => {
    expect(slugify("¿Qué hacemos con el README?")).toBe(
      "que-hacemos-con-el-readme"
    )
    expect(slugify("***")).toBe("")
    expect(slugify("a".repeat(60))).toHaveLength(40)
  })
})
