import type { ChatTransport, UIMessageChunk } from "ai"
import { findBrowserModel } from "@/libs/ai/browser/catalog"
import { getEngine, stop } from "@/libs/ai/browser/engine"
import { fitHistory } from "@/libs/ai/browser/fit-history"
import { createSpeedMeter } from "@/libs/ai/speed"
import { finishBrowserTurn } from "../actions/finish-browser-turn"
import { prepareBrowserTurn } from "../actions/prepare-browser-turn"
import type { ChatMessage, PermissionMode, TurnTrigger } from "../types"

type Metadata = NonNullable<ChatMessage["metadata"]>

/** Lo mismo que recibe `/api/chat` además del mensaje. */
interface BrowserRequest {
  model: string
  projectId?: string
  skillId?: string
  permissionMode?: PermissionMode
  voice?: boolean
  edit?: boolean
}

/**
 * Para los modelos del navegador: el servidor guarda la pregunta y arma las
 * instrucciones; la respuesta la escribe WebLLM aquí, en tu equipo, y al
 * terminar el servidor la guarda. `getBody` es lo mismo que recibe
 * `/api/chat` (modelo, proyecto, skill…).
 */
export function createBrowserTransport(
  getBody: () => Record<string, unknown>
): ChatTransport<ChatMessage> {
  return {
    async sendMessages({ chatId, messages, trigger, abortSignal, body }) {
      // Lo que manda el chat siempre, más lo de este envío (p. ej. otro modelo).
      const request: BrowserRequest = {
        ...(getBody() as unknown as BrowserRequest),
        ...(body as Partial<BrowserRequest>)
      }

      return new ReadableStream<UIMessageChunk>({
        start: (controller) => {
          // Tras Detener, el chat deja de leer: lo que llegue después se ignora.
          const write = (chunk: UIMessageChunk) => {
            try {
              controller.enqueue(chunk)
            } catch {}
          }
          return answer({
            chatId,
            message: messages.at(-1),
            trigger,
            request,
            abortSignal,
            write
          })
            .catch((error: unknown) =>
              write({
                type: "error",
                errorText:
                  error instanceof Error
                    ? error.message
                    : "El modelo del navegador no pudo responder."
              })
            )
            .finally(() => {
              try {
                controller.close()
              } catch {}
            })
        }
      })
    },
    // La respuesta vive en esta pestaña: no hay nada a qué reconectarse.
    reconnectToStream: async () => null
  }
}

interface AnswerInput {
  chatId: string
  message: ChatMessage | undefined
  trigger: TurnTrigger
  request: BrowserRequest
  abortSignal: AbortSignal | undefined
  write: (chunk: UIMessageChunk) => void
}

/** Un turno completo: preparar, escribir en streaming y guardar. */
async function answer({
  chatId,
  message,
  trigger,
  request,
  abortSignal,
  write
}: AnswerInput) {
  const model = findBrowserModel(request.model)
  if (!model || !message) throw new Error("Ese modelo del navegador no existe.")

  // 1. El servidor guarda la pregunta y arma las instrucciones.
  const turn = await prepareBrowserTurn({
    ...request,
    id: chatId,
    message,
    trigger
  })
  if ("error" in turn) throw new Error(turn.error)

  // 2. El modelo (si aún no está en la GPU, se carga desde el navegador).
  const engine = await getEngine(model.id)
  const onAbort = () => stop()
  abortSignal?.addEventListener("abort", onAbort)

  const messageId = crypto.randomUUID()
  const textId = crypto.randomUUID()
  const speed = createSpeedMeter()
  let text = ""
  let outputTokens = 0
  let inputTokens = 0

  const start: Metadata = {
    model: request.model,
    createdAt: new Date().toISOString(),
    ...(turn.versions.length > 0 && { versions: turn.versions })
  }
  write({ type: "start", messageId, messageMetadata: start })
  write({ type: "text-start", id: textId })

  // 3. Escribir en streaming.
  try {
    const chunks = await engine.chat.completions.create({
      messages: fitHistory(turn.system, turn.history, model.contextLength),
      stream: true,
      stream_options: { include_usage: true }
    })
    for await (const chunk of chunks) {
      const delta = chunk.choices[0]?.delta?.content ?? ""
      if (delta) {
        speed.wrote()
        text += delta
        write({ type: "text-delta", id: textId, delta })
      }
      if (chunk.usage) {
        inputTokens = chunk.usage.prompt_tokens
        outputTokens = chunk.usage.completion_tokens
      }
    }
  } finally {
    abortSignal?.removeEventListener("abort", onAbort)
  }
  write({ type: "text-end", id: textId })

  const end: Metadata = {
    usage: {
      inputTokens,
      outputTokens,
      totalTokens: inputTokens + outputTokens,
      inputTokenDetails: {
        noCacheTokens: undefined,
        cacheReadTokens: undefined,
        cacheWriteTokens: undefined
      },
      outputTokenDetails: {
        textTokens: undefined,
        reasoningTokens: undefined
      }
    },
    cost: 0,
    ...speed.finish(outputTokens)
  }
  write({ type: "finish", messageMetadata: end })

  // 4. El servidor guarda la respuesta (también si se detuvo a la mitad).
  await finishBrowserTurn(chatId, {
    id: messageId,
    role: "assistant",
    parts: [{ type: "text", text }],
    metadata: { ...start, ...end }
  })
}
