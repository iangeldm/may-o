// Copiado de may-o/src/features/user/libs/chat-archive.test.ts (scripts/sync-shared.mjs). No editar aquí.
import { describe, expect, it } from "vitest"
import type { PlainChat } from "@/features/chat"
import {
  chatToMarkdown,
  importBatches,
  markdownFileName,
  parseChatExport
} from "./chat-archive"

const chatGpt = [
  {
    title: "Receta de arepas",
    create_time: 1_700_000_000,
    current_node: "c",
    mapping: {
      root: { parent: null, message: null },
      sys: {
        parent: "root",
        message: {
          author: { role: "system" },
          content: { content_type: "text", parts: [""] }
        }
      },
      a: {
        parent: "sys",
        message: {
          author: { role: "user" },
          content: { content_type: "text", parts: ["¿Cómo hago arepas?"] },
          create_time: 1_700_000_010
        }
      },
      old: {
        parent: "a",
        message: {
          author: { role: "assistant" },
          content: { content_type: "text", parts: ["Versión vieja"] }
        }
      },
      c: {
        parent: "a",
        message: {
          author: { role: "assistant" },
          content: { content_type: "text", parts: ["Con harina de maíz."] },
          create_time: 1_700_000_020
        }
      }
    }
  }
]

const claude = [
  {
    name: "",
    created_at: "2026-01-02T10:00:00Z",
    chat_messages: [
      { sender: "human", text: "Hola", created_at: "2026-01-02T10:00:00Z" },
      {
        sender: "assistant",
        text: "",
        content: [{ type: "text", text: "¡Hola!" }],
        created_at: "2026-01-02T10:00:05Z"
      }
    ]
  },
  { name: "Vacía", created_at: "2026-01-03T10:00:00Z", chat_messages: [] }
]

describe("parseChatExport", () => {
  it("ChatGPT: sigue la rama visible y omite system y vacíos", () => {
    const result = parseChatExport(chatGpt)
    expect(result?.source).toBe("ChatGPT")
    const [chat] = result!.chats
    expect(chat.title).toBe("Receta de arepas")
    expect(chat.messages.map((message) => message.text)).toEqual([
      "¿Cómo hago arepas?",
      "Con harina de maíz."
    ])
    expect(chat.messages[1].model).toBe("import:ChatGPT")
    expect(chat.createdAt).toBe(new Date(1_700_000_000_000).toISOString())
  })

  it("Claude: lee el texto o su contenido y quita las vacías", () => {
    const result = parseChatExport(claude)
    expect(result?.source).toBe("Claude")
    expect(result!.chats).toHaveLength(1)
    const [chat] = result!.chats
    expect(chat.title).toBe("Conversación importada")
    expect(chat.messages).toMatchObject([
      { role: "user", text: "Hola" },
      { role: "assistant", text: "¡Hola!", model: "import:Claude" }
    ])
  })

  it("otro archivo no se reconoce", () => {
    expect(parseChatExport({ foo: 1 })).toBeNull()
    expect(parseChatExport([{ foo: 1 }])).toBeNull()
  })
})

const small = (title: string): PlainChat => ({
  title,
  createdAt: "2026-01-01T00:00:00.000Z",
  messages: [
    {
      role: "user",
      text: "x".repeat(100),
      createdAt: "2026-01-01T00:00:00.000Z"
    }
  ]
})

describe("importBatches", () => {
  it("parte por cantidad (20) y por tamaño", () => {
    const chats = Array.from({ length: 45 }, (_, index) => small(`c${index}`))
    expect(importBatches(chats).map((batch) => batch.length)).toEqual([
      20, 20, 5
    ])
    expect(importBatches(chats.slice(0, 4), 500).length).toBeGreaterThan(1)
  })

  it("una conversación que no cabe va sola y recortada", () => {
    const big: PlainChat = {
      ...small("grande"),
      messages: Array.from({ length: 10 }, () => small("m").messages[0])
    }
    const [batch] = importBatches([big], 600)
    expect(batch).toHaveLength(1)
    expect(batch[0].messages.length).toBeLessThan(10)
  })
})

describe("exportar", () => {
  it("arma el Markdown y un nombre de archivo seguro", () => {
    const markdown = chatToMarkdown({
      ...small("Plan de viaje"),
      project: "Vacaciones"
    })
    expect(markdown).toContain("# Plan de viaje")
    expect(markdown).toContain("Proyecto: Vacaciones")
    expect(markdown).toContain("## Tú")
    expect(markdownFileName(small("¡Canción de Año Nuevo!"), 2)).toBe(
      "003-cancion-de-ano-nuevo.md"
    )
  })
})
