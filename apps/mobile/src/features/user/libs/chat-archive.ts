// Copiado de may-o/src/features/user/libs/chat-archive.ts (scripts/sync-shared.mjs). No editar aquí.
import { SITE } from "@/config/site"
import type { PlainChat, PlainMessage } from "@/features/chat"

const { importBatch, importMessageChars, renameLength } = SITE.limits.chat

// Una tanda no pasa de esto: las server actions reciben hasta 1 MB.
const MAX_BATCH_BYTES = 900_000

/* ------------------------------ Importar ------------------------------ */

/** Un mensaje de ChatGPT (`conversations.json`): solo lo que se usa. */
interface ChatGptNode {
  parent?: string | null
  message?: {
    author?: { role?: string }
    content?: { content_type?: string; parts?: unknown[] }
    create_time?: number | null
    metadata?: { is_visually_hidden_from_conversation?: boolean }
  } | null
}

interface ChatGptConversation {
  title?: string
  create_time?: number
  current_node?: string
  mapping?: Record<string, ChatGptNode>
}

/** Una conversación de Claude (`conversations.json`). */
interface ClaudeConversation {
  name?: string
  created_at?: string
  chat_messages?: {
    sender?: string
    text?: string
    content?: { type?: string; text?: string }[]
    created_at?: string
  }[]
}

/**
 * Lee el `conversations.json` de ChatGPT o de Claude. Devuelve las
 * conversaciones con algo escrito; `null` si el archivo no es de ninguno.
 */
export function parseChatExport(data: unknown): {
  source: "ChatGPT" | "Claude"
  chats: PlainChat[]
} | null {
  if (!Array.isArray(data) || data.length === 0) return null
  const first = data[0] as Record<string, unknown>

  if ("mapping" in first) {
    return {
      source: "ChatGPT",
      chats: keepWritten(data.map((item) => fromChatGpt(item)))
    }
  }
  if ("chat_messages" in first) {
    return {
      source: "Claude",
      chats: keepWritten(data.map((item) => fromClaude(item)))
    }
  }
  return null
}

/*
 * ChatGPT guarda un árbol (cada respuesta regenerada es una rama): se sigue
 * la rama que se veía, desde `current_node` hasta la raíz.
 */
function fromChatGpt(conversation: ChatGptConversation): PlainChat {
  const mapping = conversation.mapping ?? {}
  const createdAt =
    fromSeconds(conversation.create_time) ?? new Date().toISOString()
  const messages: PlainMessage[] = []

  let nodeId = conversation.current_node ?? null
  // Con tope: un archivo dañado podría dar vueltas en círculo.
  for (let steps = 0; nodeId && mapping[nodeId] && steps < 10_000; steps++) {
    const { message, parent } = mapping[nodeId]
    const role = message?.author?.role
    const text = (message?.content?.parts ?? [])
      .filter((part): part is string => typeof part === "string")
      .join("\n")
    const hidden = message?.metadata?.is_visually_hidden_from_conversation
    if ((role === "user" || role === "assistant") && text.trim() && !hidden) {
      messages.unshift({
        role,
        text: clip(text),
        createdAt: fromSeconds(message?.create_time) ?? createdAt,
        model: role === "assistant" ? "import:ChatGPT" : undefined
      })
    }
    nodeId = parent ?? null
  }

  return {
    title: cleanTitle(conversation.title),
    createdAt,
    messages
  }
}

function fromClaude(conversation: ClaudeConversation): PlainChat {
  const messages = (conversation.chat_messages ?? []).flatMap(
    (message): PlainMessage[] => {
      const text =
        message.text?.trim() ||
        (message.content ?? [])
          .filter((part) => part.type === "text")
          .map((part) => part.text ?? "")
          .join("\n")
      if (!text.trim()) return []
      const role = message.sender === "human" ? "user" : "assistant"
      return [
        {
          role,
          text: clip(text),
          createdAt:
            toIso(message.created_at) ??
            toIso(conversation.created_at) ??
            new Date().toISOString(),
          model: role === "assistant" ? "import:Claude" : undefined
        }
      ]
    }
  )

  return {
    title: cleanTitle(conversation.name),
    createdAt:
      toIso(conversation.created_at) ??
      messages[0]?.createdAt ??
      new Date().toISOString(),
    messages
  }
}

/**
 * Tandas para enviar al servidor: hasta `importBatch` conversaciones y menos
 * de 1 MB cada una. Una conversación muy larga va sola y recortada.
 */
export function importBatches(
  chats: PlainChat[],
  maxBytes = MAX_BATCH_BYTES
): PlainChat[][] {
  const batches: PlainChat[][] = []
  let current: PlainChat[] = []
  let size = 0

  for (const original of chats) {
    const chat = fitChat(original, maxBytes)
    const chatSize = bytes(chat)
    if (
      current.length > 0 &&
      (current.length === importBatch || size + chatSize > maxBytes)
    ) {
      batches.push(current)
      current = []
      size = 0
    }
    current.push(chat)
    size += chatSize
  }
  if (current.length > 0) batches.push(current)
  return batches
}

/* ------------------------------ Exportar ------------------------------ */

/** Una conversación como documento Markdown. */
export function chatToMarkdown(chat: PlainChat): string {
  const header = [
    `# ${chat.title}`,
    "",
    `_${new Date(chat.createdAt).toLocaleString("es-CO")}${chat.project ? ` · Proyecto: ${chat.project}` : ""}_`
  ]
  const body = chat.messages.map(
    (message) =>
      `## ${message.role === "user" ? "Tú" : SITE.brand.name}\n\n${message.text}`
  )
  return [...header, "", ...body].join("\n\n").replace(/\n{3,}/g, "\n\n") + "\n"
}

/** Un nombre de archivo seguro y único: "003-receta-de-arepas.md". */
export function markdownFileName(chat: PlainChat, index: number): string {
  const slug =
    chat.title
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 50) || "conversacion"
  return `${String(index + 1).padStart(3, "0")}-${slug}.md`
}

/* ------------------------------ Ayudas ------------------------------ */

function keepWritten(chats: PlainChat[]) {
  return chats.filter((chat) => chat.messages.length > 0)
}

function cleanTitle(title: string | undefined) {
  return (title?.trim() || "Conversación importada").slice(0, renameLength)
}

function clip(text: string) {
  return text.trim().slice(0, importMessageChars)
}

function fromSeconds(seconds: number | null | undefined) {
  return typeof seconds === "number"
    ? new Date(seconds * 1000).toISOString()
    : undefined
}

function toIso(value: string | undefined) {
  if (!value) return undefined
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}

function bytes(value: unknown) {
  return new TextEncoder().encode(JSON.stringify(value)).length
}

// Si no cabe sola, se quitan mensajes del final hasta que quepa.
function fitChat(chat: PlainChat, maxBytes: number): PlainChat {
  if (bytes(chat) <= maxBytes) return chat
  const messages = [...chat.messages]
  while (messages.length > 1 && bytes({ ...chat, messages }) > maxBytes) {
    messages.pop()
  }
  return { ...chat, messages }
}
