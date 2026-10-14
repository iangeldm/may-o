import http from "node:http"

/*
 * Un servidor compatible con OpenAI en el puerto de LM Studio (1234): la app
 * lo detecta sola como modelo local y Work lo llama directo. Cada pedido con
 * herramientas (los pasos del agente) responde el siguiente paso del guion;
 * los que van sin herramientas (elegir el perfil, el título) responden
 * "asistente" sin gastarlo.
 */

export type FakeStep =
  | { text: string }
  | { tools: { name: string; input: Record<string, unknown> }[] }

export const FAKE_MODEL = "e2e-guion"
const PORT = 1234

export interface FakeModel {
  /** Lo que responde de aquí en adelante (el último paso se repite). */
  script: (steps: FakeStep[]) => void
  /** Cuántos pedidos de chat recibió. */
  calls: () => number
  close: () => Promise<void>
}

export async function startFakeModel(): Promise<FakeModel> {
  let steps: FakeStep[] = [{ text: "Hola, soy el modelo de prueba." }]
  let calls = 0

  const server = http.createServer((request, response) => {
    let body = ""
    request.on("data", (chunk) => (body += chunk))
    request.on("end", () => {
      if (request.url?.endsWith("/models")) {
        response.writeHead(200, { "Content-Type": "application/json" })
        response.end(JSON.stringify({ data: [{ id: FAKE_MODEL }] }))
        return
      }
      const parsed = body ? (JSON.parse(body) as { tools?: unknown[] }) : {}
      if (!parsed.tools?.length) {
        response.writeHead(200, { "Content-Type": "text/event-stream" })
        response.end(toSse({ text: "asistente" }))
        return
      }
      calls += 1
      const step = steps.length > 1 ? steps.shift()! : steps[0]
      response.writeHead(200, { "Content-Type": "text/event-stream" })
      response.end(toSse(step))
    })
  })
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject)
    server.listen(PORT, "127.0.0.1", () => resolve())
  })

  return {
    script: (next) => {
      steps = [...next]
    },
    calls: () => calls,
    close: () => new Promise((resolve) => server.close(() => resolve()))
  }
}

function toSse(step: FakeStep): string {
  const base = {
    id: "e2e",
    object: "chat.completion.chunk",
    created: 0,
    model: FAKE_MODEL
  }
  const usage = { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 }
  const chunks =
    "text" in step
      ? [
          {
            ...base,
            choices: [
              {
                index: 0,
                delta: { role: "assistant", content: step.text },
                finish_reason: null
              }
            ]
          },
          {
            ...base,
            choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
            usage
          }
        ]
      : [
          {
            ...base,
            choices: [
              {
                index: 0,
                delta: {
                  role: "assistant",
                  tool_calls: step.tools.map((call, index) => ({
                    index,
                    id: `call_${Date.now()}_${index}`,
                    type: "function",
                    function: {
                      name: call.name,
                      arguments: JSON.stringify(call.input)
                    }
                  }))
                },
                finish_reason: null
              }
            ]
          },
          {
            ...base,
            choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }],
            usage
          }
        ]
  return `${chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join("")}data: [DONE]\n\n`
}
