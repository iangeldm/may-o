import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync
} from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, beforeEach, describe, expect, it } from "vitest"
import { dataDir, mayoHome } from "./config"
import { listProfiles, profilesCommand } from "./profiles"

const root = mkdtempSync(path.join(os.tmpdir(), "mayo-profiles-"))
const quiet = { out: () => {}, err: () => {} }

beforeEach(() => {
  process.env.MAYO_HOME = root
  delete process.env.MAYO_PROFILE
})
afterAll(() => {
  delete process.env.MAYO_HOME
  delete process.env.MAYO_PROFILE
  rmSync(root, { recursive: true, force: true })
})

describe("perfiles", () => {
  it("cada perfil tiene su carpeta (config, datos, AGENTS.md)", () => {
    expect(mayoHome()).toBe(root)
    process.env.MAYO_PROFILE = "trabajo"
    expect(mayoHome()).toBe(path.join(root, "profiles", "trabajo"))
    expect(dataDir()).toBe(path.join(root, "profiles", "trabajo", "data"))
    // Un nombre raro no sale de la carpeta: se usa el principal.
    process.env.MAYO_PROFILE = "../otro"
    expect(mayoHome()).toBe(root)
  })

  it("crear copia la config y el AGENTS.md, no la memoria; archivar no borra", () => {
    writeFileSync(path.join(root, "config.json"), '{"model":"ollama:qwen3"}')
    writeFileSync(path.join(root, "AGENTS.md"), "Usa pnpm.")
    mkdirSync(path.join(root, "data", "memory"), { recursive: true })
    expect(profilesCommand(["create", "casa"], quiet)).toBe(0)
    const dir = path.join(root, "profiles", "casa")
    expect(readdirSync(dir).sort()).toEqual(["AGENTS.md", "config.json"])
    expect(profilesCommand(["create", "casa"], quiet)).toBe(1)
    expect(profilesCommand(["create", "Mal Nombre"], quiet)).toBe(1)
    expect(listProfiles()).toEqual(["casa"])

    process.env.MAYO_PROFILE = "casa"
    expect(profilesCommand(["remove", "casa"], quiet)).toBe(1)
    delete process.env.MAYO_PROFILE
    expect(profilesCommand(["remove", "casa"], quiet)).toBe(0)
    expect(existsSync(dir)).toBe(false)
    expect(readdirSync(path.join(root, "profiles", ".archive"))).toHaveLength(1)
    expect(listProfiles()).toEqual([])
  })
})
