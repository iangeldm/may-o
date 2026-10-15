import { ShadowGit, closeStores, createCheckpoint } from "@may-o/agent"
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
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import type { ChatMessage } from "@/features/chat"
import * as store from "./local-store"
import { forkThread, previewRewind, rewindThread, turnIdOf } from "./rewind"

// La Papelera de verdad no: en las pruebas se borra.
vi.mock("@may-o/agent", async (original) => ({
  ...(await original<typeof import("@may-o/agent")>()),
  sendToRecycleBin: (target: string) =>
    Promise.resolve(rmSync(target, { recursive: true, force: true }))
}))

/* Volver a un mensaje y bifurcar, con el store de Work de verdad. */

const root = mkdtempSync(path.join(os.tmpdir(), "mayo-rewind-"))
const user = "11111111-2222-3333-4444-666666666666"
let counter = 0

beforeAll(() => {
  process.env.MAYO_USER_DATA = path.join(root, "userData")
})
afterAll(() => {
  closeStores()
  rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
})

const message = (
  id: string,
  role: "user" | "assistant",
  text: string
): ChatMessage => ({
  id,
  role,
  parts: [{ type: "text", text }],
  metadata: { createdAt: new Date().toISOString() }
})

/** Un proyecto con una conversación de dos turnos que cambian `notas.txt`. */
async function setup(git: boolean) {
  counter += 1
  const folder = path.join(root, `proyecto-${counter}`)
  mkdirSync(folder, { recursive: true })
  const notes = path.join(folder, "notas.txt")
  writeFileSync(notes, "v0")
  if (git) {
    const run = (...args: string[]) =>
      execFileSync("git", args, { cwd: folder, encoding: "utf8" })
    run("init", "-q")
    run("config", "user.email", "e2e@mayo.test")
    run("config", "user.name", "Prueba")
    run("add", ".")
    run("commit", "-q", "-m", "inicio")
  }
  const project = await store.createProject(user, {
    name: `P${counter}`,
    folder
  })
  const threadId = crypto.randomUUID()
  await store.ensureThread(user, {
    id: threadId,
    projectId: project!.id,
    title: "Notas",
    permissionMode: "manual"
  })
  const work = store.workStore(user)
  const checkpoints = path.join(store.userDir(user), "checkpoints", threadId)

  // Cada turno: la foto (git) o el punto de restauración, y el cambio.
  for (const [index, id] of ["u1", "u2"].entries()) {
    await store.saveMessage(user, threadId, message(id, "user", `pide ${id}`))
    if (git) {
      const snapshot = await new ShadowGit(work.dataDir, folder).snapshot()
      work.addEvent({
        threadId,
        turnId: turnIdOf(id),
        kind: "snapshot",
        detail: snapshot.hash,
        undoable: true
      })
    } else {
      await createCheckpoint(checkpoints, turnIdOf(id)).before(notes)
    }
    writeFileSync(notes, `v${index + 1}`)
    await store.saveMessage(
      user,
      threadId,
      message(`a${index + 1}`, "assistant", "listo")
    )
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
  return { threadId, notes, folder }
}

describe.each([
  ["con git", true],
  ["sin git", false]
])("volver a un mensaje %s", (_label, git) => {
  it("quita desde ese mensaje y deja los archivos como antes", async () => {
    const { threadId, notes } = await setup(git)
    const preview = await previewRewind(user, threadId, "u2")
    expect(preview).toMatchObject({
      messages: 2,
      mode: git ? "git" : "checkpoints"
    })
    expect("changes" in preview && preview.changes.join()).toMatch(/notas/)

    const result = await rewindThread(user, threadId, "u2", true)
    expect(result).toMatchObject({ text: "pide u2" })
    expect(readFileSync(notes, "utf8")).toBe("v1")
    expect(
      store
        .workStore(user)
        .messages(threadId)
        .map((item) => item.id)
    ).toEqual(["u1", "a1"])
  })

  it("solo la conversación: los archivos quedan", async () => {
    const { threadId, notes } = await setup(git)
    await rewindThread(user, threadId, "u1", false)
    expect(readFileSync(notes, "utf8")).toBe("v2")
    expect(store.workStore(user).messages(threadId)).toEqual([])
  })
})

describe("volver y bifurcar: límites", () => {
  it("solo a un mensaje tuyo", async () => {
    const { threadId } = await setup(false)
    expect(await rewindThread(user, threadId, "a1", true)).toEqual({
      error: "Solo se puede volver a un mensaje tuyo."
    })
  })

  it("bifurca hasta una respuesta sin tocar el origen ni los archivos", async () => {
    const { threadId, notes } = await setup(true)
    const result = await forkThread(user, threadId, "a1")
    expect("id" in result).toBe(true)
    if (!("id" in result)) return
    const work = store.workStore(user)
    expect(work.messages(result.id).map((item) => item.id)).toEqual([
      "u1",
      "a1"
    ])
    expect(work.thread(result.id)?.title).toBe("Notas · bifurcación")
    expect(work.messages(threadId)).toHaveLength(4)
    expect(readFileSync(notes, "utf8")).toBe("v2")
    expect(existsSync(notes)).toBe(true)
  })
})
