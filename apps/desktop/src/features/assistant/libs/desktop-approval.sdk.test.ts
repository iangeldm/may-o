import { Chat } from "@ai-sdk/react"
import {
  type ChatTransport,
  type UIMessage,
  type UIMessageChunk,
  lastAssistantMessageIsCompleteWithApprovalResponses,
  lastAssistantMessageIsCompleteWithToolCalls
} from "ai"
import { describe, expect, it } from "vitest"
import { awaitsDesktopRun, desktopCallsToRun } from "./desktop-approval"

/*
 * Con el `Chat` real del AI SDK: lo que la página ve al terminar una respuesta
 * con una acción del computador. Comprueba el supuesto del arreglo: la petición
 * de permiso llega en la misma respuesta, después de `onToolCall`.
 */

function transport(chunks: UIMessageChunk[]): ChatTransport<UIMessage> & {
  sent: number
} {
  const self = {
    sent: 0,
    sendMessages: async () => {
      self.sent += 1
      return new ReadableStream<UIMessageChunk>({
        start(controller) {
          for (const chunk of chunks) controller.enqueue(chunk)
          controller.close()
        }
      })
    },
    reconnectToStream: async () => null
  }
  return self
}

const toolCall = (name: string): UIMessageChunk[] => [
  { type: "start" },
  { type: "start-step" },
  {
    type: "tool-input-available",
    toolCallId: "c1",
    toolName: name,
    input: { action: "shutdown" }
  }
]

async function finish(chunks: UIMessageChunk[]) {
  const sender = transport(chunks)
  let calledBeforeApproval = false
  let finished: UIMessage | undefined
  const chat = new Chat<UIMessage>({
    transport: sender,
    // La misma condición que use-conversation.ts y el asistente de voz.
    sendAutomaticallyWhen: (options) =>
      !awaitsDesktopRun(options.messages) &&
      (lastAssistantMessageIsCompleteWithApprovalResponses(options) ||
        lastAssistantMessageIsCompleteWithToolCalls(options)),
    onToolCall: () => {
      calledBeforeApproval = true
    },
    onFinish: ({ message }) => {
      finished = message
    }
  })
  await chat.sendMessage({ text: "apaga el equipo" })
  return { chat, sender, finished, calledBeforeApproval }
}

describe("acciones del computador con el Chat del AI SDK", () => {
  it("con petición de permiso: onToolCall llega antes, pero al terminar no hay nada que correr", async () => {
    const { finished, calledBeforeApproval } = await finish([
      ...toolCall("pc_power"),
      { type: "tool-approval-request", approvalId: "a1", toolCallId: "c1" },
      { type: "finish-step" },
      { type: "finish" }
    ])
    // Por esto el arreglo no ejecuta en onToolCall.
    expect(calledBeforeApproval).toBe(true)
    expect(desktopCallsToRun(finished?.parts ?? [], new Set())).toEqual([])
  })

  it("sin petición de permiso (Auto, herramienta sin permiso): corre al terminar", async () => {
    const { finished } = await finish([
      { type: "start" },
      { type: "start-step" },
      {
        type: "tool-input-available",
        toolCallId: "c2",
        toolName: "pc_media",
        input: { action: "play" }
      },
      { type: "finish-step" },
      { type: "finish" }
    ])
    expect(
      desktopCallsToRun(finished?.parts ?? [], new Set()).map(
        (item) => item.toolName
      )
    ).toEqual(["pc_media"])
  })

  it("el «sí» no reenvía la conversación hasta que llega el resultado", async () => {
    const { chat, sender } = await finish([
      ...toolCall("pc_power"),
      { type: "tool-approval-request", approvalId: "a1", toolCallId: "c1" },
      { type: "finish-step" },
      { type: "finish" }
    ])
    await chat.addToolApprovalResponse({ id: "a1", approved: true })
    expect(sender.sent).toBe(1)
    expect(awaitsDesktopRun(chat.messages)).toBe(true)
    // Con el resultado puesto, la conversación sigue sola (y lleva el «sí»).
    await chat.addToolOutput({
      tool: "pc_power" as never,
      toolCallId: "c1",
      output: { ok: true } as never
    })
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(sender.sent).toBe(2)
  })
})
