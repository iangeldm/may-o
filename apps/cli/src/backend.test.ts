import { mkdtempSync, rmSync } from "node:fs"
import { type Server, createServer } from "node:http"
import type { AddressInfo } from "node:net"
import os from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { closeStores } from "@may-o/agent"
import { type ScriptStep, scriptedModel } from "@may-o/agent/testing"
import { remoteAdmin } from "./admin"
import { checkServer, remoteBackend, saveServerToken } from "./backend"
import { closeLinks } from "./gateway/links"
import type { ResolvedModel } from "./models"
import { createApi } from "./server/api"
import { addUser } from "./server/users"
import { forgetMasterKey } from "./server/vault"

/*
 * La TUI conectada a un `mayo serve` (mayo connect + --server): un servidor
 * HTTP de verdad con el modelo guionado, y el Backend remoto hablándole.
 */

const root = mkdtempSync(path.join(os.tmpdir(), "mayo-remote-"))
let server: Server
let base = ""
let model = scriptedModel([{ text: "hola" }])
const useScript = (steps: ScriptStep[]) => {
  model = scriptedModel(steps)
}
let owner = ""
let guest = ""

beforeAll(async () => {
  process.env.MAYO_HOME = path.join(root, "home")
  forgetMasterKey()
  owner = addUser("duena", "admin").token
  guest = addUser("invitada").token
  server = createServer(
    createApi("test", {
      resolver: () => async (id) =>
        ({
          model,
          id,
          source: "anthropic",
          modelId: "claude-test",
          direct: true
        }) satisfies ResolvedModel
    })
  )
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(() => {
  server.close()
  closeLinks()
  closeStores()
  rmSync(root, { recursive: true, force: true })
})

describe("Backend remoto", () => {
  it("connect prueba el token y dice quién eres", async () => {
    expect(await checkServer(base, guest)).toMatchObject({
      name: "invitada",
      role: "user"
    })
    await expect(checkServer(base, "mayo_falso")).rejects.toThrow()
  })

  it("una conversación de punta a punta, con permiso incluido", async () => {
    await saveServerToken(base, owner)
    const backend = await remoteBackend(
      { name: "local", url: base },
      { mode: "manual" }
    )
    expect(await backend.setModel("anthropic:claude-test")).toEqual({
      ok: true
    })

    useScript([{ text: "Hola desde el servidor." }])
    const seen: string[] = []
    const first = await backend.send(
      { text: "hola" },
      {
        resolved: null,
        onMessage: (message) =>
          seen.push(
            message.parts
              .map((part) => (part.type === "text" ? part.text : ""))
              .join("")
          )
      }
    )
    expect(first.error).toBeNull()
    expect(seen.at(-1)).toContain("Hola desde el servidor.")

    // Un comando de la dueña pide permiso; se responde y sigue.
    useScript([
      { tools: [{ name: "sh_run", input: { command: 'node -e "1"' } }] },
      { text: "Corrió." }
    ])
    const asked = await backend.send({ text: "corre algo" }, { resolved: null })
    expect(asked.approvals).toHaveLength(1)
    const done = await backend.send(
      {
        approvals: [
          { approvalId: asked.approvals[0]!.approvalId, approved: true }
        ]
      },
      { resolved: null }
    )
    expect(done.error).toBeNull()
    expect(JSON.stringify(done.message?.parts)).toContain("Corrió.")

    const threads = await backend.threads()
    expect(threads.some((thread) => thread.id === backend.threadId)).toBe(true)
    expect((await backend.messages()).length).toBeGreaterThanOrEqual(4)
  }, 30_000)

  it("/server remoto: la dueña administra; la invitada no", async () => {
    const status = await remoteAdmin(base, owner).status()
    expect(status.reachable).toBe(true)
    expect(status.people.map((person) => person.name)).toContain("invitada")
    await expect(remoteAdmin(base, guest).status()).rejects.toThrow(/dueña/)
  })
})
