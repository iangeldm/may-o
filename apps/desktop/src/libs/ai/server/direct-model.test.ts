import { streamText } from "ai"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import http from "node:http"
import type { AddressInfo } from "node:net"
import os from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { createDirectModel } from "./direct-model"
import { listLocalModels } from "./local-catalog"
import { forgetLocalCredentials } from "./local-credentials"
import { resolveWorkModel } from "./work-model"

/*
 * El camino directo de punta a punta, sin red: un servidor falso compatible
 * con OpenAI (como Ollama o LM Studio) y un puente de claves falso (como el
 * de Electron). Comprueba listar modelos, decidir la ruta y responder.
 */

const TOKEN = "puente-de-prueba"
const requests: { url: string; auth?: string; body?: unknown }[] = []
let openai: http.Server
let bridge: http.Server
let baseUrl = ""
const root = mkdtempSync(path.join(os.tmpdir(), "mayo-direct-"))

function sse(chunks: unknown[]) {
  return (
    chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join("") +
    "data: [DONE]\n\n"
  )
}

beforeAll(async () => {
  openai = http.createServer((request, response) => {
    let body = ""
    request.on("data", (chunk) => (body += chunk))
    request.on("end", () => {
      requests.push({
        url: request.url ?? "",
        auth: request.headers.authorization,
        body: body ? JSON.parse(body) : undefined
      })
      if (request.url === "/v1/models") {
        response.writeHead(200, { "Content-Type": "application/json" })
        response.end(
          JSON.stringify({
            data: [{ id: "qwen3:8b" }, { id: "nomic-embed-text" }]
          })
        )
        return
      }
      response.writeHead(200, { "Content-Type": "text/event-stream" })
      response.end(
        sse([
          {
            id: "1",
            object: "chat.completion.chunk",
            created: 0,
            model: "qwen3:8b",
            choices: [
              {
                index: 0,
                delta: { role: "assistant", content: "Hola desde " },
                finish_reason: null
              }
            ]
          },
          {
            id: "1",
            object: "chat.completion.chunk",
            created: 0,
            model: "qwen3:8b",
            choices: [
              { index: 0, delta: { content: "tu PC" }, finish_reason: "stop" }
            ],
            usage: { prompt_tokens: 7, completion_tokens: 4, total_tokens: 11 }
          }
        ])
      )
    })
  })
  await new Promise<void>((resolve) => openai.listen(0, "127.0.0.1", resolve))
  baseUrl = `http://127.0.0.1:${(openai.address() as AddressInfo).port}/v1`

  bridge = http.createServer((request, response) => {
    if (request.headers.authorization !== `Bearer ${TOKEN}`) {
      response.writeHead(403).end()
      return
    }
    response.writeHead(200, { "Content-Type": "application/json" })
    response.end(
      JSON.stringify([{ provider: "custom", apiKey: "clave-local", baseUrl }])
    )
  })
  await new Promise<void>((resolve) => bridge.listen(0, "127.0.0.1", resolve))
  process.env.MAYO_USER_DATA = root
  writeFileSync(
    path.join(root, "key-bridge.json"),
    JSON.stringify({
      port: (bridge.address() as AddressInfo).port,
      token: TOKEN
    })
  )
  forgetLocalCredentials()
})

afterAll(() => {
  openai.close()
  bridge.close()
  delete process.env.MAYO_USER_DATA
  rmSync(root, { recursive: true, force: true })
})

describe("modelos directos", () => {
  it("responde en streaming por la API compatible con OpenAI", async () => {
    const model = createDirectModel(
      { provider: "custom", apiKey: "", baseUrl },
      "qwen3:8b"
    )
    const result = streamText({ model, prompt: "hola" })
    expect(await result.text).toBe("Hola desde tu PC")
    expect((await result.totalUsage).outputTokens).toBe(4)
    const call = requests.findLast((item) =>
      item.url.endsWith("/chat/completions")
    )
    expect(call?.body).toMatchObject({ model: "qwen3:8b", stream: true })
  })

  it("lista los modelos del servidor local sin los de embeddings", async () => {
    const { models } = await listLocalModels()
    const mine = models.filter((model) => model.source === "custom")
    expect(mine.map((model) => model.id)).toEqual(["custom:qwen3:8b"])
    expect(mine[0]).toMatchObject({ local: true, tools: true, free: true })
    const list = requests.findLast((item) => item.url === "/v1/models")
    expect(list?.auth).toBe("Bearer clave-local")
  })

  it("un modelo local va directo con la clave del puente, sin May-O Server", async () => {
    const resolved = await resolveWorkModel("custom:qwen3:8b")
    expect(resolved).toMatchObject({
      direct: true,
      source: "custom",
      modelId: "qwen3:8b",
      spendWarning: null
    })
    if ("error" in resolved) throw new Error(resolved.error)
    const result = streamText({ model: resolved.model, prompt: "hola" })
    expect(await result.text).toBe("Hola desde tu PC")
    const call = requests.findLast((item) =>
      item.url.endsWith("/chat/completions")
    )
    expect(call?.auth).toBe("Bearer clave-local")
  })
})
