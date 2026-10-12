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
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { closeStores } from "@/agent/session/store"
import {
  createCheckpoint,
  previewUndo,
  undoLast
} from "@/agent/snapshot/checkpoints"
import type { ChatMessage } from "@/features/chat"
import { VOICE_THREAD_ID } from "../types"
import * as store from "./local-store"
import { voiceHistory } from "./voice-history"

/* Lo que Work guarda en el equipo, de verdad, en una carpeta temporal. */

const root = mkdtempSync(path.join(os.tmpdir(), "mayo-local-"))
const user = "11111111-2222-3333-4444-555555555555"
const at = (...parts: string[]) => path.join(root, "pc", ...parts)

beforeAll(() => {
  process.env.MAYO_USER_DATA = path.join(root, "userData")
  mkdirSync(at(), { recursive: true })
})
afterAll(() => {
  closeStores()
  rmSync(root, { recursive: true, force: true })
})

function message(
  id: string,
  role: "user" | "assistant",
  text: string,
  createdAt = new Date().toISOString()
): ChatMessage {
  return { id, role, parts: [{ type: "text", text }], metadata: { createdAt } }
}

describe("local-store", () => {
  it("guarda proyectos y conversaciones solo si el proyecto existe", async () => {
    const project = await store.createProject(user, {
      name: "Tienda",
      folder: at()
    })
    expect(project?.name).toBe("Tienda")

    const lost = await store.ensureThread(user, {
      id: "sin-proyecto",
      projectId: "otro",
      title: "x",
      permissionMode: "manual"
    })
    expect(lost).toBeNull()

    const thread = await store.ensureThread(user, {
      id: "hilo-1",
      projectId: project!.id,
      title: "Hola",
      permissionMode: "auto"
    })
    expect(thread?.permissionMode).toBe("auto")
    const index = await store.readIndex(user)
    expect(index.threads.map((item) => item.id)).toEqual(["hilo-1"])
  })

  it("guarda mensajes, los reemplaza por id, regenera y rebobina", async () => {
    await store.saveMessage(user, "hilo-1", message("a", "user", "uno"))
    await store.saveMessage(user, "hilo-1", message("b", "assistant", "dos"))
    await store.saveMessage(user, "hilo-1", message("b", "assistant", "dos!"))
    let messages = await store.readMessages(user, "hilo-1")
    expect(messages.map((item) => item.id)).toEqual(["a", "b"])

    const removed = await store.removeLastAnswer(user, "hilo-1")
    expect(removed?.id).toBe("b")
    await store.rewindMessages(user, "hilo-1", "a")
    messages = await store.readMessages(user, "hilo-1")
    expect(messages).toEqual([])
  })

  it("la de la voz existe siempre y se crea sin proyecto", async () => {
    expect((await store.getThread(user, VOICE_THREAD_ID))?.title).toBe(
      "Mayo · voz"
    )
    const voice = await store.ensureThread(user, {
      id: VOICE_THREAD_ID,
      projectId: null,
      title: "lo que sea",
      permissionMode: "manual"
    })
    expect(voice?.projectId).toBeNull()
  })

  it("no acepta ids con rutas", () => {
    expect(store.isValidId("../../etc")).toBe(false)
    expect(store.isValidId("voz")).toBe(true)
    expect(() => store.userDir("..\\otro")).toThrow()
  })

  it("borrar un proyecto borra sus conversaciones", async () => {
    const { projects } = await store.readIndex(user)
    await store.deleteProject(user, projects[0].id)
    const index = await store.readIndex(user)
    expect(index.projects).toEqual([])
    expect(index.threads.map((item) => item.id)).toEqual([VOICE_THREAD_ID])
  })

  it("guarda y lee los turnos de voz por fecha", async () => {
    await store.appendVoiceTurn(user, { created_at: "2026-01-01T00:00:00Z" })
    await store.appendVoiceTurn(user, { created_at: "2026-09-01T00:00:00Z" })
    const turns = await store.readVoiceTurns(user, "2026-06-01T00:00:00Z")
    expect(turns).toHaveLength(1)
  })
})

describe("checkpoints (Deshacer)", () => {
  const dir = () => path.join(root, "checkpoints")

  it("restaura lo editado, quita lo creado y devuelve lo movido", async () => {
    writeFileSync(at("nota.txt"), "original")
    writeFileSync(at("viejo.txt"), "me muevo")
    const checkpoint = createCheckpoint(dir(), "turno-1")

    await checkpoint.before(at("nota.txt"))
    writeFileSync(at("nota.txt"), "cambiado")
    await checkpoint.before(at("nueva", "sub", "a.txt"))
    mkdirSync(at("nueva", "sub"), { recursive: true })
    writeFileSync(at("nueva", "sub", "a.txt"), "nuevo")
    await checkpoint.command("npm install")
    await checkpoint.moved(at("viejo.txt"), at("movido.txt"))
    writeFileSync(at("movido.txt"), "me muevo")
    rmSync(at("viejo.txt"))

    const preview = await previewUndo(dir())
    expect(preview?.changes).toEqual([
      "Restaura nota.txt",
      "Quita nueva",
      "Devuelve movido.txt a pc"
    ])
    expect(preview?.notes[0]).toMatch(/npm install/)

    const discarded: string[] = []
    await undoLast(dir(), async (target) => {
      discarded.push(path.basename(target))
      rmSync(target, { recursive: true, force: true })
    })
    expect(readFileSync(at("nota.txt"), "utf8")).toBe("original")
    expect(existsSync(at("nueva"))).toBe(false)
    expect(existsSync(at("viejo.txt"))).toBe(true)
    expect(discarded).toEqual(["nueva", "nota.txt"])
    // Ya no queda nada que deshacer.
    expect(await previewUndo(dir())).toBeNull()
  })

  it("recupera lo que se mandó a la Papelera", async () => {
    mkdirSync(at("Facturas"))
    writeFileSync(at("Facturas", "enero.pdf"), "pdf")
    const checkpoint = createCheckpoint(dir(), "turno-2")
    await checkpoint.before(at("Facturas"))
    rmSync(at("Facturas"), { recursive: true })

    await undoLast(dir(), async () => {})
    expect(readFileSync(at("Facturas", "enero.pdf"), "utf8")).toBe("pdf")
  })
})

describe("voiceHistory", () => {
  it("solo la sesión actual y empezando por una pregunta", () => {
    const old = "2026-10-01T08:00:00Z"
    const now = "2026-10-01T10:00:00Z"
    const later = "2026-10-01T10:01:00Z"
    const history = voiceHistory([
      message("1", "user", "ayer", old),
      message("2", "assistant", "ok", old),
      message("3", "assistant", "suelta", now),
      message("4", "user", "hoy", now),
      message("5", "assistant", "listo", later)
    ])
    expect(history.map((item) => item.id)).toEqual(["4", "5"])
  })

  it("con tope de mensajes", () => {
    const at = new Date().toISOString()
    const many = Array.from({ length: 30 }, (_, index) =>
      message(String(index), index % 2 ? "assistant" : "user", "x", at)
    )
    const history = voiceHistory(many, { max: 6 })
    expect(history.length).toBeLessThanOrEqual(6)
    expect(history[0].role).toBe("user")
  })
})
