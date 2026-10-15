import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync
} from "node:fs"
import os from "node:os"
import path from "node:path"
import { DatabaseSync } from "node:sqlite"
import { afterAll, describe, expect, it } from "vitest"
import { type NewThread, closeStores, openStore } from "./store"

/* El SQLite del agente, de verdad, en una carpeta temporal. */

const root = mkdtempSync(path.join(os.tmpdir(), "mayo-store-"))
afterAll(() => {
  closeStores()
  rmSync(root, { recursive: true, force: true })
})

const text = (id: string, role: string, value: string) => ({
  id,
  role,
  parts: [{ type: "text", text: value }],
  metadata: { createdAt: "2026-10-01T10:00:00.000Z" }
})

describe("store", () => {
  it("migra los JSON de antes y los deja como respaldo", () => {
    const dir = path.join(root, "legado")
    mkdirSync(path.join(dir, "threads"), { recursive: true })
    writeFileSync(
      path.join(dir, "index.json"),
      JSON.stringify({
        projects: [
          { id: "p1", name: "Tienda", folder: "C:\\x", createdAt: "2026-01-01" }
        ],
        threads: [
          {
            id: "h1",
            projectId: "p1",
            title: "Hola",
            permissionMode: "auto",
            pinned: true,
            createdAt: "2026-01-01",
            updatedAt: "2026-01-02"
          }
        ]
      })
    )
    writeFileSync(
      path.join(dir, "threads", "h1.json"),
      JSON.stringify([
        text("a", "user", "¿Qué logo elegimos?"),
        text("b", "assistant", "El logotipo azul")
      ])
    )
    writeFileSync(
      path.join(dir, "threads", "voz.json"),
      JSON.stringify([text("v", "user", "abre Spotify")])
    )

    const store = openStore(dir)
    expect(store.projects().map((p) => p.name)).toEqual(["Tienda"])
    const thread = store.thread("h1")
    expect(thread?.permissionMode).toBe("auto")
    expect(thread?.pinned).toBe(true)
    expect(thread?.updatedAt).toBe("2026-01-02")
    expect(store.messages("h1").map((m) => m.id)).toEqual(["a", "b"])
    expect(store.messages("voz")).toHaveLength(1)
    expect(existsSync(path.join(dir, "index.json.bak"))).toBe(true)
    expect(existsSync(path.join(dir, "threads.bak"))).toBe(true)
  })

  it("busca sin tildes y con prefijo", () => {
    const store = openStore(path.join(root, "legado"))
    const hits = store.search("logo")
    expect(hits.map((hit) => hit.messageId).sort()).toEqual(["a", "b"])
    expect(store.search("que logo")[0]?.title).toBe("Hola")
    expect(store.search("")).toEqual([])
  })

  it("reemplaza por id, rebobina y quita resúmenes que ya no aplican", () => {
    const store = openStore(path.join(root, "nuevo"))
    const now = new Date().toISOString()
    store.insertThread({
      id: "t",
      projectId: null,
      title: "x",
      permissionMode: "manual",
      pinned: false,
      profile: null,
      createdAt: now,
      updatedAt: now
    })
    store.saveMessage("t", text("1", "user", "uno"))
    store.saveMessage("t", text("2", "assistant", "dos"))
    store.saveMessage("t", text("2", "assistant", "dos!"))
    store.saveMessage("t", text("3", "user", "tres"))
    store.saveCompaction("t", "2", "resumen")
    expect(store.messages("t").map((m) => m.id)).toEqual(["1", "2", "3"])

    store.removeFrom("t", "2")
    expect(store.messages("t").map((m) => m.id)).toEqual(["1"])
    expect(store.compactions("t")).toEqual([])
    expect(store.search("tres")).toEqual([])
  })

  it("entrega cada mensaje para encaminar una sola vez", () => {
    const store = openStore(path.join(root, "nuevo"))
    store.pushSteer("t", "no, en la otra carpeta")
    expect(store.takeSteer("t")).toEqual(["no, en la otra carpeta"])
    expect(store.takeSteer("t")).toEqual([])
    store.saveTodos("t", [{ text: "a", status: "pending" }])
    expect(store.todos("t")).toHaveLength(1)
  })
})

describe("worktree de una conversación", () => {
  it("agrega la columna a una base de antes y guarda el worktree", () => {
    const dir = path.join(root, "vieja")
    mkdirSync(dir, { recursive: true })
    // Una base creada antes de los worktrees (sin la columna).
    const old = new DatabaseSync(path.join(dir, "mayo.db"))
    old.exec(
      `create table threads(id text primary key, project_id text, title text not null,
        permission_mode text not null default 'manual', pinned integer not null default 0,
        profile text, system_snapshot text, created_at text not null, updated_at text not null);
       insert into threads(id, title, created_at, updated_at) values ('h', 'Hola', 'a', 'a');`
    )
    old.close()

    const store = openStore(dir)
    expect(store.thread("h")?.worktree).toBeNull()
    const worktree = {
      folder: "/home/ana/.mayo/worktrees/repo/x-1a2b",
      branch: "mayo/x-1a2b",
      base: "abc",
      repo: "/home/ana/repo"
    }
    store.updateThread("h", { worktree })
    expect(store.thread("h")?.worktree).toEqual(worktree)
    store.updateThread("h", { title: "Otro" })
    expect(store.thread("h")?.worktree).toEqual(worktree)
    store.updateThread("h", { worktree: null })
    expect(store.thread("h")?.worktree).toBeNull()
  })
})

describe("bifurcar", () => {
  it("copia los mensajes hasta uno y los resúmenes que caben", () => {
    const store = openStore(path.join(root, "bifurcar"))
    const thread = (id: string): NewThread => ({
      id,
      projectId: null,
      title: id,
      permissionMode: "manual",
      pinned: false,
      profile: "codigo",
      createdAt: "2026-10-01",
      updatedAt: "2026-10-01"
    })
    store.insertThread(thread("origen"))
    for (const [id, role] of [
      ["u1", "user"],
      ["a1", "assistant"],
      ["u2", "user"],
      ["a2", "assistant"]
    ] as const) {
      store.saveMessage("origen", text(id, role, `texto ${id}`))
    }
    store.saveCompaction("origen", "a1", "resumen hasta a1")
    store.saveCompaction("origen", "a2", "resumen hasta a2")

    expect(store.forkThread("origen", "a1", thread("rama"))).toBe(2)
    expect(store.messages("rama").map((item) => item.id)).toEqual(["u1", "a1"])
    expect(store.compactions("rama").map((item) => item.summary)).toEqual([
      "resumen hasta a1"
    ])
    // El origen queda igual.
    expect(store.messages("origen")).toHaveLength(4)
    // Lo copiado también se busca.
    expect(
      store.search("texto a1").some((hit) => hit.threadId === "rama")
    ).toBe(true)
    expect(store.forkThread("origen", "no-existe", thread("otra"))).toBe(0)
    expect(store.thread("otra")).toBeNull()
  })
})
