import http from "node:http"

/*
 * Un `mayo serve` falso para la instancia remota: salud, persona, Telegram y
 * una conversación que responde con el stream de mensajes de UI del AI SDK
 * (el mismo formato que el de verdad). Guarda lo que recibió para revisarlo.
 */

export const REMOTE_PORT = 4798
export const REMOTE_TOKEN = `mayo_${"e2eRemoto".repeat(5)}`

export interface FakeRemote {
  /** Los cuerpos que llegaron a POST /v1/threads/:id/messages. */
  turns: unknown[]
  close: () => Promise<void>
}

export async function startFakeRemote(): Promise<FakeRemote> {
  const turns: unknown[] = []
  const threads: { id: string; title: string; updatedAt: string }[] = []

  const server = http.createServer((request, response) => {
    let body = ""
    request.on("data", (chunk) => (body += chunk))
    request.on("end", () => {
      const url = request.url ?? "/"
      const json = (status: number, value: unknown) => {
        response.writeHead(status, { "Content-Type": "application/json" })
        response.end(JSON.stringify(value))
      }
      if (url === "/v1/health") return json(200, { ok: true, version: "9.9.9" })
      if (request.headers.authorization !== `Bearer ${REMOTE_TOKEN}`) {
        return json(401, { error: "Falta el token o no sirve." })
      }
      if (url === "/v1/me") {
        return json(200, {
          id: "u1",
          name: "Ana",
          role: "admin",
          settings: { model: "openrouter:openrouter/free" },
          keys: [],
          shell: true,
          localModels: true
        })
      }
      if (url === "/v1/telegram" && request.method === "GET") {
        return json(200, { bot: "@mayo_e2e_bot", linked: [] })
      }
      if (url === "/v1/telegram/pair") {
        return json(201, {
          code: "ABCD2345",
          expiresAt: new Date(Date.now() + 600_000).toISOString(),
          bot: "@mayo_e2e_bot",
          link: "https://t.me/mayo_e2e_bot?start=ABCD2345"
        })
      }
      if (url === "/v1/threads" && request.method === "GET") {
        return json(200, threads)
      }
      if (url === "/v1/threads" && request.method === "POST") {
        const thread = {
          id: `remoto-${threads.length + 1}`,
          title: "Nueva conversación",
          permissionMode: "manual",
          updatedAt: new Date().toISOString()
        }
        threads.unshift(thread)
        return json(201, thread)
      }
      const match = /^\/v1\/threads\/([\w-]+)(\/\w+)?$/.exec(url)
      const thread = threads.find((item) => item.id === match?.[1])
      if (!match || !thread) return json(404, { error: "No existe." })
      if (!match[2] && request.method === "GET") {
        return json(200, { thread, messages: [], pending: {}, running: false })
      }
      if (match[2] === "/messages") {
        const turn = JSON.parse(body) as { text?: string }
        turns.push(turn)
        thread.title = turn.text ?? thread.title
        response.writeHead(200, {
          "Content-Type": "text/event-stream",
          "x-vercel-ai-ui-message-stream": "v1"
        })
        const chunks = [
          { type: "start", messageId: `r-${turns.length}` },
          { type: "start-step" },
          { type: "text-start", id: "t" },
          { type: "text-delta", id: "t", delta: "Hola desde tu servidor." },
          { type: "text-end", id: "t" },
          { type: "finish-step" },
          { type: "finish" }
        ]
        response.end(
          `${chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join("")}data: [DONE]\n\n`
        )
        return
      }
      if (match[2]) return json(200, { ok: true })
      json(404, { error: "No existe." })
    })
  })
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject)
    server.listen(REMOTE_PORT, "127.0.0.1", () => resolve())
  })

  return {
    turns,
    close: () => new Promise((resolve) => server.close(() => resolve()))
  }
}
