import { execFileSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { readGitStatus } from "./git-status"

let repo: string
let plain: string

function git(...args: string[]) {
  execFileSync("git", args, { cwd: repo, stdio: "ignore" })
}

beforeAll(() => {
  repo = mkdtempSync(path.join(os.tmpdir(), "mayo-git-"))
  plain = mkdtempSync(path.join(os.tmpdir(), "mayo-plain-"))
  git("init", "-q", "-b", "main")
  git("config", "user.email", "test@example.com")
  git("config", "user.name", "Test")
  writeFileSync(path.join(repo, "a.txt"), "uno\ndos\ntres\n")
  git("add", ".")
  git("commit", "-q", "-m", "inicio")
})

afterAll(() => {
  rmSync(repo, { recursive: true, force: true })
  rmSync(plain, { recursive: true, force: true })
})

describe("readGitStatus", () => {
  it("null fuera de un repo", async () => {
    expect(await readGitStatus(plain)).toBeNull()
  })

  it("sin cambios: la rama y cero", async () => {
    const status = await readGitStatus(repo)
    expect(status).toMatchObject({
      branch: "main",
      files: 0,
      added: 0,
      removed: 0
    })
    expect(status?.commit).toMatch(/^[0-9a-f]{7}$/)
  })

  it("cuenta líneas cambiadas y las de los archivos nuevos", async () => {
    writeFileSync(path.join(repo, "a.txt"), "uno\nDOS\n")
    writeFileSync(path.join(repo, "nuevo.txt"), "x\ny")
    const status = await readGitStatus(repo)
    // a.txt: +1 −2; nuevo.txt: +2.
    expect(status).toMatchObject({ files: 2, added: 3, removed: 2 })
  })
})
