// Copiado de may-o/src/features/chat/libs/share.test.ts (scripts/sync-shared.mjs). No editar aquí.
import { describe, expect, it } from "vitest"
import type { ChatMessage } from "../types"
import { shareableParts } from "./share"

describe("shareableParts", () => {
  it("deja el texto y los artefactos; quita adjuntos y herramientas", () => {
    const parts = [
      { type: "text", text: "Hola" },
      { type: "reasoning", text: "Pienso" },
      { type: "file", mediaType: "image/png", url: "storage:x.png" },
      {
        type: "tool-notion_search",
        toolCallId: "t1",
        state: "output-available",
        input: {},
        output: { secreto: true }
      },
      {
        type: "tool-artifact",
        toolCallId: "t2",
        state: "output-available",
        input: { type: "html", title: "Juego", content: "<p>hola</p>" },
        output: {}
      }
    ] as ChatMessage["parts"]

    expect(shareableParts(parts).map((part) => part.type)).toEqual([
      "text",
      "reasoning",
      "tool-artifact"
    ])
  })
})
