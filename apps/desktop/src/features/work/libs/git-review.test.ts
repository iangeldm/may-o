import { execFileSync } from "node:child_process"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"
import {
  diffFile,
  listChanges,
  listTree,
  previewFile,
  revertFile,
  revertHunk
} from "./git-review"

// La Papelera de verdad no: en las pruebas se borra.
vi.mock("@may-o/agent", () => ({
  sendToRecycleBin: (target: string) =>
    Promise.resolve(rmSync(target, { recursive: true, force: true }))
}))

/* El panel de revisión con un repo de git de verdad en una carpeta temporal. */

const base = mkdtempSync(path.join(os.tmpdir(), "mayo-review-"))
let repo = ""
let counter = 0
afterAll(() =>
  rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
)

const git = (...args: string[]) =>
  execFileSync("git", args, { cwd: repo, encoding: "utf8" })
const write = (file: string, text: string) => {
  mkdirSync(path.dirname(path.join(repo, file)), { recursive: true })
  writeFileSync(path.join(repo, file), text)
}
const read = (file: string) => readFileSync(path.join(repo, file), "utf8")

const ORIGINAL = Array.from({ length: 20 }, (_, i) => `línea ${i + 1}`).join(
  "\n"
)

beforeEach(() => {
  counter += 1
  repo = path.join(base, `r${counter}`)
  mkdirSync(repo)
  git("init", "-q")
  git("config", "user.email", "e2e@mayo.test")
  git("config", "user.name", "Prueba")
  git("config", "core.autocrlf", "false")
  write("a.txt", `${ORIGINAL}\n`)
  write("viejo.txt", "se va\n")
  write("src/b.ts", "export const b = 1\n")
  git("add", ".")
  git("commit", "-q", "-m", "inicio")
})

describe("revisión con git", () => {
  it("lista modificados, borrados, renombrados y nuevos con sus líneas", async () => {
    write("a.txt", `${ORIGINAL.replace("línea 2", "dos")}\nfinal\n`)
    rmSync(path.join(repo, "viejo.txt"))
    git("mv", "src/b.ts", "src/c.ts")
    write("nuevo.md", "hola\n")
    const list = await listChanges(repo)
    expect(list?.initial).toBe(false)
    expect(list?.files).toEqual([
      { path: "a.txt", status: "modified", additions: 2, deletions: 1 },
      { path: "nuevo.md", status: "untracked", additions: null, deletions: 0 },
      {
        path: "src/c.ts",
        status: "renamed",
        from: "src/b.ts",
        additions: 0,
        deletions: 0
      },
      { path: "viejo.txt", status: "deleted", additions: 0, deletions: 1 }
    ])
  })

  it("una carpeta sin git da null", async () => {
    const plain = path.join(base, "sin-git")
    mkdirSync(plain, { recursive: true })
    expect(await listChanges(plain)).toBeNull()
  })

  it("separa en bloques y revierte solo uno", async () => {
    write(
      "a.txt",
      `${ORIGINAL.replace("línea 2", "dos").replace("línea 19", "diecinueve")}\n`
    )
    const diff = await diffFile(repo, "a.txt")
    expect(diff.hunks).toHaveLength(2)
    expect(diff.hunks[0]?.lines).toContain("+dos")
    await revertHunk(repo, "a.txt", diff.hunks[1]!.id)
    expect(read("a.txt")).toContain("dos")
    expect(read("a.txt")).toContain("línea 19")
    expect(read("a.txt")).not.toContain("diecinueve")
  })

  it("un bloque viejo no se aplica: pide actualizar", async () => {
    write("a.txt", `${ORIGINAL.replace("línea 2", "dos")}\n`)
    const diff = await diffFile(repo, "a.txt")
    write("a.txt", `${ORIGINAL.replace("línea 2", "DOS")}\n`)
    await expect(revertHunk(repo, "a.txt", diff.hunks[0]!.id)).rejects.toThrow(
      /actualiza/
    )
    expect(read("a.txt")).toContain("DOS")
  })

  it("revierte con finales CRLF", async () => {
    write("crlf.txt", "uno\r\ndos\r\ntres\r\n")
    git("add", ".")
    git("commit", "-q", "-m", "crlf")
    write("crlf.txt", "uno\r\nDOS\r\ntres\r\n")
    const diff = await diffFile(repo, "crlf.txt")
    await revertHunk(repo, "crlf.txt", diff.hunks[0]!.id)
    expect(read("crlf.txt")).toBe("uno\r\ndos\r\ntres\r\n")
  })

  it("revertir archivo: modificado, borrado, nuevo y preparado", async () => {
    write("a.txt", "otra cosa\n")
    rmSync(path.join(repo, "viejo.txt"))
    write("nuevo.md", "hola\n")
    write("preparado.md", "listo\n")
    git("add", "preparado.md")
    for (const file of ["a.txt", "viejo.txt", "nuevo.md", "preparado.md"]) {
      await revertFile(repo, file)
    }
    expect(read("a.txt")).toBe(`${ORIGINAL}\n`)
    expect(read("viejo.txt")).toBe("se va\n")
    expect(existsSync(path.join(repo, "nuevo.md"))).toBe(false)
    expect(existsSync(path.join(repo, "preparado.md"))).toBe(false)
    expect((await listChanges(repo))?.files).toEqual([])
  })

  it("solo toca archivos que cambiaron", async () => {
    await expect(revertFile(repo, "a.txt")).rejects.toThrow(/ya no tiene/)
    await expect(revertFile(repo, "../fuera.txt")).rejects.toThrow()
  })

  it("un archivo nuevo se muestra entero como un bloque", async () => {
    write("nuevo.md", "uno\ndos\n")
    const diff = await diffFile(repo, "nuevo.md")
    expect(diff.hunks).toEqual([
      expect.objectContaining({
        header: "@@ -0,0 +1,2 @@",
        lines: ["+uno", "+dos"]
      })
    ])
  })
})

describe("árbol del proyecto", () => {
  it("lista un nivel, carpetas primero, sin .git", async () => {
    expect(await listTree(repo, "")).toEqual([
      { name: "src", path: "src", dir: true },
      { name: "a.txt", path: "a.txt", dir: false },
      { name: "viejo.txt", path: "viejo.txt", dir: false }
    ])
    expect(await listTree(repo, "src")).toEqual([
      { name: "b.ts", path: "src/b.ts", dir: false }
    ])
  })

  it("no sale de la carpeta y muestra texto", async () => {
    await expect(listTree(repo, "..")).rejects.toThrow(/fuera del proyecto/)
    await expect(previewFile(repo, "../x")).rejects.toThrow(/fuera/)
    expect(await previewFile(repo, "src/b.ts")).toEqual({
      path: "src/b.ts",
      text: "export const b = 1\n",
      reason: null
    })
    writeFileSync(path.join(repo, "bin.dat"), Buffer.from([0, 1, 2]))
    expect((await previewFile(repo, "bin.dat")).reason).toMatch(/binario/)
  })
})
