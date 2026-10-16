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
import { DatabaseSync } from "node:sqlite"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { fixInstall } from "./doctor"
import { log, parseSince, readLogs } from "./logs"
import { backup } from "./ops"

/* Lo que mantiene un servidor andando: registros, respaldos y arreglos. */

const root = mkdtempSync(path.join(os.tmpdir(), "mayo-ops-"))
const home = path.join(root, "home")
beforeAll(() => {
  process.env.MAYO_HOME = home
})
afterAll(() => rmSync(root, { recursive: true, force: true }))

describe("registros", () => {
  it("guardan una línea por evento, sin secretos, y se filtran por nivel", () => {
    log("serve", "info", "arrancó")
    log(
      "serve",
      "error",
      "falló con sk-ant-api03-abcdefghijklmnopqrstuvwxyz0123456789"
    )
    const all = readLogs("serve")
    expect(all.map((line) => line.level)).toEqual(["info", "error"])
    expect(all[1]?.text).not.toContain("abcdefghijklmnop")
    expect(readLogs("serve", { level: "error" })).toHaveLength(1)
    expect(readLogs("gateway")).toEqual([])
  })

  it("--since entiende 30m, 2h y 1d", () => {
    expect(parseSince("30m")).toBe(1_800_000)
    expect(parseSince("2h")).toBe(7_200_000)
    expect(parseSince("1d")).toBe(86_400_000)
    expect(parseSince("ayer")).toBeNull()
  })
})

describe("respaldos", () => {
  it("copian la configuración y las bases de datos (en caliente)", () => {
    mkdirSync(path.join(home, "data"), { recursive: true })
    writeFileSync(path.join(home, "config.json"), '{"model":"ollama:qwen3"}')
    const db = new DatabaseSync(path.join(home, "data", "mayo.db"))
    db.exec("create table t(x); insert into t values (42)")
    const target = backup("prueba")
    db.close()
    expect(existsSync(path.join(target, "config.json"))).toBe(true)
    const copy = new DatabaseSync(path.join(target, "data", "mayo.db"))
    expect(copy.prepare("select x from t").get()).toEqual({ x: 42 })
    copy.close()
    expect(readdirSync(path.join(home, "backups"))).toHaveLength(1)
  })
})

describe("doctor --fix", () => {
  it("aparta un config.json que no se lee y crea lo que falta", () => {
    writeFileSync(path.join(home, "config.json"), "{ roto")
    const done = fixInstall()
    expect(done.some((line) => line.includes("config.json"))).toBe(true)
    expect(existsSync(path.join(home, "config.json.roto"))).toBe(true)
    expect(existsSync(path.join(home, "logs"))).toBe(true)
    expect(fixInstall()).toEqual(["Nada que arreglar."])
  })
})
