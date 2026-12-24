import * as acp from "@agentclientprotocol/sdk"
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
import { pathToFileURL } from "node:url"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { closeStores } from "@may-o/agent"
import { type ScriptStep, scriptedModel } from "@may-o/agent/testing"
import { acpAgent, promptText } from "./agent"

/*
 * `mayo acp` de punta a punta: el cliente ACP del SDK (lo que hace Zed)
 * conectado en memoria al agente, con el modelo guionado y el motor de
 * verdad sobre una carpeta temporal.
 */

const root = mkdtempSync(path.join(os.tmpdir(), "mayo-acp-"))
beforeAll(() => {
  process.env.MAYO_HOME = path.join(root, "home")
  mkdirSync(process.env.MAYO_HOME, { recursive: true })
  writeFileSync(
    path.join(process.env.MAYO_HOME, "config.json"),
    JSON.stringify({ model: "anthropic:claude-test" })
  )
})
afterAll(() => {
  closeStores()
  rmSync(root, { recursive: true, force: true })
})

let counter = 0
function connect(
  script: ScriptStep[],
  answer: (request: acp.RequestPermissionRequest) => string | null = () => "yes"
) {
  counter += 1
  const folder = path.join(root, `w${counter}`)
  mkdirSync(folder, { recursive: true })
  const updates: acp.SessionUpdate[] = []
  const asked: acp.RequestPermissionRequest[] = []
  const agent = acpAgent({
    version: "0.0.0-test",
    resolve: async (id) => ({
      model: scriptedModel(script),
      id,
      source: "anthropic",
      modelId: "claude-test",
      direct: true
    })
  })
  const connection = acp
    .client({ name: "editor" })
    .onNotification("session/update", ({ params }) => {
      updates.push(params.update)
    })
    .onRequest("session/request_permission", ({ params }) => {
      asked.push(params)
      const optionId = answer(params)
      return optionId
        ? { outcome: { outcome: "selected", optionId } }
        : { outcome: { outcome: "cancelled" } }
    })
    .connect(agent)
  return { agent: connection.agent, folder, updates, asked, connection }
}

/** ACP pide presentarse antes de abrir una sesión. */
const start = (agent: ReturnType<typeof connect>["agent"]) =>
  agent.request("initialize", {
    protocolVersion: acp.PROTOCOL_VERSION,
    clientCapabilities: {}
  })

const said = (updates: acp.SessionUpdate[]) =>
  updates
    .flatMap((update) =>
      update.sessionUpdate === "agent_message_chunk" &&
      update.content.type === "text"
        ? [update.content.text]
        : []
    )
    .join("")

describe("mayo acp", () => {
  it("se presenta, abre una sesión con modos y comandos y responde", async () => {
    const { agent, folder, updates, connection } = connect([
      { text: "Hola desde el editor." }
    ])
    const init = await agent.request("initialize", {
      protocolVersion: acp.PROTOCOL_VERSION,
      clientCapabilities: {}
    })
    expect(init.agentCapabilities?.loadSession).toBe(true)
    expect(init.agentInfo?.name).toBe("mayo")

    const session = await agent.request("session/new", {
      cwd: folder,
      mcpServers: []
    })
    expect(session.modes?.availableModes.map((mode) => mode.id)).toEqual([
      "manual",
      "auto",
      "plan"
    ])
    const result = await agent.request("session/prompt", {
      sessionId: session.sessionId,
      prompt: [{ type: "text", text: "hola" }]
    })
    expect(result.stopReason).toBe("end_turn")
    expect(said(updates)).toBe("Hola desde el editor.")
    const commands = updates.find(
      (update) => update.sessionUpdate === "available_commands_update"
    )
    expect(
      commands?.sessionUpdate === "available_commands_update" &&
        commands.availableCommands.map((command) => command.name)
    ).toEqual(expect.arrayContaining(["init", "pr", "compact"]))
    connection.close()
  })

  it("una herramienta: la llamada, su permiso y su resultado", async () => {
    const { agent, folder, updates, asked, connection } = connect([
      {
        tools: [
          {
            name: "sh_run",
            input: { command: 'node -e "console.log(41+1)"' }
          }
        ]
      },
      { text: "Da 42." }
    ])
    await start(agent)
    const session = await agent.request("session/new", {
      cwd: folder,
      mcpServers: []
    })
    const result = await agent.request("session/prompt", {
      sessionId: session.sessionId,
      prompt: [{ type: "text", text: "¿cuánto da?" }]
    })
    expect(result.stopReason).toBe("end_turn")
    expect(asked).toHaveLength(1)
    expect(asked[0].toolCall.kind).toBe("execute")
    expect(asked[0].options.map((option) => option.optionId)).toEqual([
      "yes",
      "always",
      "no"
    ])
    const call = updates.find((update) => update.sessionUpdate === "tool_call")
    expect(call?.sessionUpdate === "tool_call" && call.kind).toBe("execute")
    const done = updates.find(
      (update) =>
        update.sessionUpdate === "tool_call_update" &&
        update.status === "completed"
    )
    expect(JSON.stringify(done)).toContain("42")
    expect(said(updates)).toBe("Da 42.")
    connection.close()
  })

  it("decir que no al permiso: el comando no corre", async () => {
    const { agent, folder, updates, connection } = connect(
      [
        {
          tools: [
            {
              name: "sh_run",
              input: {
                command: `node -e "require('fs').writeFileSync('x.txt','1')"`
              }
            }
          ]
        },
        { text: "Entendido, no lo corro." }
      ],
      () => "no"
    )
    await start(agent)
    const session = await agent.request("session/new", {
      cwd: folder,
      mcpServers: []
    })
    await agent.request("session/prompt", {
      sessionId: session.sessionId,
      prompt: [{ type: "text", text: "crea x" }]
    })
    expect(existsSync(path.join(folder, "x.txt"))).toBe(false)
    expect(
      updates.some(
        (update) =>
          update.sessionUpdate === "tool_call_update" &&
          update.status === "failed"
      )
    ).toBe(true)
    expect(said(updates)).toBe("Entendido, no lo corro.")
    connection.close()
  })

  it("escribe archivos como diff y cargar repite la conversación", async () => {
    const script: ScriptStep[] = [
      {
        tools: [
          { name: "fs_write", input: { path: "nota.md", content: "# Hola\n" } }
        ]
      },
      { text: "Escribí nota.md." }
    ]
    const first = connect(script)
    await start(first.agent)
    const session = await first.agent.request("session/new", {
      cwd: first.folder,
      mcpServers: []
    })
    await first.agent.request("session/prompt", {
      sessionId: session.sessionId,
      prompt: [{ type: "text", text: "escribe una nota" }]
    })
    expect(readFileSync(path.join(first.folder, "nota.md"), "utf8")).toBe(
      "# Hola\n"
    )
    const diff = first.updates.find(
      (update) => update.sessionUpdate === "tool_call_update"
    )
    expect(
      diff?.sessionUpdate === "tool_call_update" && diff.content?.[0]
    ).toMatchObject({
      type: "diff",
      path: path.join(first.folder, "nota.md"),
      newText: "# Hola\n"
    })
    first.connection.close()

    // Otro editor (u otra ventana) la retoma.
    const second = connect([])
    await start(second.agent)
    const listed = await second.agent.request("session/list", {
      cwd: first.folder
    })
    expect(listed.sessions.map((item) => item.sessionId)).toContain(
      session.sessionId
    )
    await second.agent.request("session/load", {
      sessionId: session.sessionId,
      cwd: first.folder,
      mcpServers: []
    })
    expect(
      second.updates.some(
        (update) =>
          update.sessionUpdate === "user_message_chunk" &&
          update.content.type === "text" &&
          update.content.text === "escribe una nota"
      )
    ).toBe(true)
    expect(said(second.updates)).toBe("Escribí nota.md.")
    second.connection.close()
  })

  it("cambia de modo", async () => {
    const { agent, folder, connection } = connect([])
    await start(agent)
    const session = await agent.request("session/new", {
      cwd: folder,
      mcpServers: []
    })
    await agent.request("session/set_mode", {
      sessionId: session.sessionId,
      modeId: "auto"
    })
    const listed = await agent.request("session/list", { cwd: folder })
    expect(listed.sessions).toHaveLength(1)
    const loaded = await agent.request("session/load", {
      sessionId: session.sessionId,
      cwd: folder,
      mcpServers: []
    })
    expect(loaded?.modes?.currentModeId).toBe("auto")
    await expect(
      agent.request("session/set_mode", {
        sessionId: session.sessionId,
        modeId: "turbo"
      })
    ).rejects.toThrow()
    connection.close()
  })

  it("el texto del editor: menciones de archivos y recursos adjuntos", () => {
    const folder = path.join(root, "menciones")
    mkdirSync(folder, { recursive: true })
    writeFileSync(path.join(folder, "a.ts"), "export const a = 1\n")
    const { text, attachments } = promptText(
      [
        { type: "text", text: "Revisa " },
        {
          type: "resource_link",
          name: "a.ts",
          uri: pathToFileURL(path.join(folder, "a.ts")).href
        },
        {
          type: "resource",
          resource: {
            uri: pathToFileURL(path.join(folder, "b.ts")).href,
            text: "const b = 2"
          }
        }
      ],
      folder
    )
    expect(text).toBe("Revisa @a.ts")
    expect(attachments).toContain('<archivo ruta="a.ts">')
    expect(attachments).toContain('<archivo ruta="b.ts">\nconst b = 2')
  })
})
