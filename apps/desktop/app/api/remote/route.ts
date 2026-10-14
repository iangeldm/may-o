import { createUIMessageStream, createUIMessageStreamResponse } from "ai"
import { z } from "zod"
import type { ChatMessage } from "@/features/chat"
import {
  RemoteError,
  isRemoteId,
  readRemote,
  remoteFetch,
  toRemoteTurn
} from "@/features/remote/server"

/*
 * Hablar con el agente de tu servidor (mayo serve) desde Work. La ventana
 * manda lo mismo que a /api/work (el último mensaje); aquí se convierte a lo
 * que entiende POST /v1/threads/:id/messages y su respuesta (el stream de
 * mensajes de UI del AI SDK, el mismo formato de Work) se devuelve tal cual.
 * El token nunca llega a la ventana. Detener corta también allá.
 */
export const maxDuration = 3600

const requestSchema = z.object({
  id: z.string().max(64),
  message: z.looseObject({
    id: z.string().min(1).max(200),
    role: z.enum(["user", "assistant"]),
    parts: z.array(z.looseObject({ type: z.string().max(100) })).max(5000)
  }),
  trigger: z.enum(["submit-message", "regenerate-message"]),
  edit: z.boolean().optional()
})

export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success || !isRemoteId(parsed.data.id)) {
    return new Response("Petición no válida.", { status: 400 })
  }
  const { id, trigger, edit } = parsed.data
  const message = parsed.data.message as unknown as ChatMessage
  const turn = toRemoteTurn(message, { trigger, edit })
  if ("error" in turn) return new Response(turn.error, { status: 400 })

  const remote = await readRemote()
  let upstream: Response
  try {
    upstream = await remoteFetch(
      `/v1/threads/${id}/messages`,
      { method: "POST", body: JSON.stringify(turn.body), stream: true },
      remote
    )
  } catch (error) {
    const { status, message: text } =
      error instanceof RemoteError
        ? error
        : { status: 502, message: "Algo falló al hablar con tu servidor." }
    return new Response(text, { status: status >= 500 ? 502 : status })
  }

  // Faltan respuestas (otro permiso pendiente): nada que mostrar todavía.
  if (upstream.status === 202 || !upstream.body) {
    await upstream.body?.cancel()
    return createUIMessageStreamResponse({
      stream: createUIMessageStream({ execute: () => {} })
    })
  }

  // «Detener» (o cerrar la conversación) corta la respuesta allá también.
  let finished = false
  const body = upstream.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      flush: () => {
        finished = true
      }
    })
  )
  request.signal.addEventListener("abort", () => {
    if (finished) return
    void remoteFetch(
      `/v1/threads/${id}/stop`,
      { method: "POST" },
      remote
    ).catch(() => {})
  })
  return new Response(body, {
    headers: {
      "Content-Type":
        upstream.headers.get("content-type") ?? "text/event-stream",
      "Cache-Control": "no-cache",
      "x-vercel-ai-ui-message-stream": "v1"
    }
  })
}
