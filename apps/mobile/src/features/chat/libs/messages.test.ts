// Copiado de may-o/src/features/chat/libs/messages.test.ts (scripts/sync-shared.mjs). No editar aquí.
import { describe, expect, it } from "vitest"
import { messageText } from "@/libs/ai/messages"
import type { ChatMessage } from "../types"
import { buildTitle, cleanTitle, hasContent, showVersion } from "./messages"

function message(parts: ChatMessage["parts"]): ChatMessage {
  return { id: "1", role: "assistant", parts }
}

describe("messageText", () => {
  it("junta solo las partes de texto", () => {
    const answer = message([
      { type: "reasoning", text: "Pienso…" },
      { type: "text", text: "Hola, " },
      { type: "text", text: "mundo" }
    ])
    expect(messageText(answer)).toBe("Hola, mundo")
  })

  it("devuelve vacío sin mensaje", () => {
    expect(messageText(undefined)).toBe("")
  })
})

describe("buildTitle", () => {
  it("usa los primeros 60 caracteres del mensaje", () => {
    const long = "a".repeat(80)
    expect(buildTitle(message([{ type: "text", text: long }]))).toHaveLength(60)
  })

  it("usa un título por defecto si no hay texto", () => {
    expect(buildTitle(message([]))).toBe("Nueva conversación")
  })
})

describe("hasContent", () => {
  it("es falso mientras solo hay texto vacío", () => {
    expect(hasContent(message([{ type: "text", text: "  " }]))).toBe(false)
  })

  it("es verdadero con razonamiento o texto", () => {
    expect(hasContent(message([{ type: "reasoning", text: "Pienso" }]))).toBe(
      true
    )
    expect(hasContent(message([{ type: "text", text: "Hola" }]))).toBe(true)
    expect(
      hasContent(
        message([
          {
            type: "dynamic-tool",
            toolName: "read_url",
            toolCallId: "1",
            state: "input-available",
            input: {}
          }
        ])
      )
    ).toBe(true)
  })
})

describe("showVersion", () => {
  const answer: ChatMessage = {
    id: "a1",
    role: "assistant",
    parts: [{ type: "text", text: "Nueva" }],
    metadata: {
      model: "openrouter:b",
      versions: [
        { parts: [{ type: "text", text: "Vieja" }], model: "openrouter:a" }
      ]
    }
  }

  it("muestra una versión anterior con su modelo y otro id", () => {
    const old = showVersion(answer, 0)
    expect(messageText(old)).toBe("Vieja")
    expect(old.metadata?.model).toBe("openrouter:a")
    expect(old.id).toBe("a1:v0")
  })

  it("el último índice es la respuesta actual", () => {
    expect(showVersion(answer, 1)).toBe(answer)
  })
})

describe("cleanTitle", () => {
  it("deja solo el nombre", () => {
    expect(cleanTitle('Título: "Detalles para landing page".')).toBe(
      "Detalles para landing page"
    )
    expect(cleanTitle("\n**Receta de arepas**\nOtra línea")).toBe(
      "Receta de arepas"
    )
  })

  it("corta lo muy largo", () => {
    expect(cleanTitle("a".repeat(200))).toHaveLength(80)
  })
})
