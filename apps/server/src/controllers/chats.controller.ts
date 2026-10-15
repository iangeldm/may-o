import type { Request, Response } from "express"
import { z } from "zod"
import { SITE } from "@/config/site"
import { messageText } from "@/libs/ai/messages"
import { hasContent, toTranscript } from "@/libs/chat/messages"
import { shareableParts } from "@/libs/chat/share"
import { NO_SESSION, SAVE_ERROR } from "@/libs/errors/http-error"
import { AttachmentModel } from "@/models/attachment.model"
import { ChatModel } from "@/models/chat.model"
import { MessageModel } from "@/models/message.model"
import { ProjectModel } from "@/models/project.model"
import { ProviderKeyModel } from "@/models/provider-key.model"
import { WorkShareModel } from "@/models/work-share.model"
import type { ChatMessage } from "@/types/chat"
import type { Json } from "@/types/database.types"
import { signAttachments } from "@/utils/attachments"
import { deleteLastAnswer, prepareTurn } from "@/utils/chat-turn"
import { getAuth } from "@/utils/http"
import { getProfile } from "@/utils/profile"
import { recordUsage } from "@/utils/usage"

const { importBatch, importMessageChars, renameLength, searchLength } =
  SITE.limits.chat

// La base de datos entrega hasta 1000 filas por consulta: se piden por páginas.
const PAGE = 1000

// El formato de un id de enlace (uuid).
const SHARE_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Lo que llega de un archivo de otra app (ChatGPT o Claude, leído en el cliente).
const importSchema = z
  .array(
    z.object({
      title: z.string().trim().min(1).max(renameLength),
      createdAt: z.iso.datetime({ offset: true }),
      messages: z
        .array(
          z.object({
            role: z.enum(["user", "assistant"]),
            text: z.string().min(1).max(importMessageChars),
            createdAt: z.iso.datetime({ offset: true }),
            model: z.string().max(80).optional()
          })
        )
        .min(1)
    })
  )
  .min(1)
  .max(importBatch)

/*
 * /api/chats: las conversaciones guardadas de quien llama. Cada método
 * responde lo mismo que su server action en la web (listas, `null` o un
 * `ActionResult` con status 200).
 */
export class ChatsController {
  /** GET /api/chats — el sidebar: primero las fijadas, sin las archivadas. */
  static async list(req: Request, res: Response) {
    res.json(await ChatModel.listSidebar(getAuth(req)))
  }

  /** GET /api/chats/archived */
  static async archived(req: Request, res: Response) {
    res.json(await ChatModel.listArchived(getAuth(req)))
  }

  /** GET /api/chats/search?q= — título y texto (también las archivadas). */
  static async search(req: Request, res: Response) {
    const text = String(req.query.q ?? "")
      .trim()
      .slice(0, searchLength)
    res.json(text ? await ChatModel.search(getAuth(req), text) : [])
  }

  /** GET /api/chats/:id — `null` si no existe o es de otra persona. */
  static async show(req: Request, res: Response) {
    res.json(await ChatModel.findPage(getAuth(req), req.params.id as string))
  }

  /** GET /api/chats/:id/messages — en orden, con los adjuntos firmados. */
  static async messages(req: Request, res: Response) {
    const auth = getAuth(req)
    const messages = await MessageModel.list(auth, req.params.id as string)
    res.json(await signAttachments(auth, messages))
  }

  /** POST /api/chats — `{ ok }`: false si el id o el proyecto son de otra persona. */
  static async create(req: Request, res: Response) {
    const auth = getAuth(req)
    const { projectId } = req.body
    if (projectId && !(await ProjectModel.exists(auth, projectId))) {
      return res.json({ ok: false })
    }
    res.json({ ok: await ChatModel.create(auth, req.body) })
  }

  /** PATCH /api/chats/:id — el nombre (a mano o el que escribe la IA). */
  static async rename(req: Request, res: Response) {
    const name = req.body.title.trim().slice(0, renameLength)
    if (!name) return res.json({ error: "Escribe un nombre." })

    const saved = await ChatModel.rename(
      getAuth(req),
      req.params.id as string,
      name
    )
    res.json(saved ? {} : { error: "No pudimos cambiar el nombre." })
  }

  /** POST /api/chats/:id/pin — `{ value }`: fijarla arriba o soltarla. */
  static async pin(req: Request, res: Response) {
    const saved = await ChatModel.update(
      getAuth(req),
      req.params.id as string,
      {
        pinned_at: req.body.value ? new Date().toISOString() : null
      }
    )
    res.json(saved ? {} : { error: "No pudimos fijar la conversación." })
  }

  /** POST /api/chats/:id/archive — `{ value }`: sacarla del sidebar o devolverla. */
  static async archive(req: Request, res: Response) {
    // Al archivarla deja de estar fijada: si vuelve, vuelve como una más.
    const changes = req.body.value
      ? { archived_at: new Date().toISOString(), pinned_at: null }
      : { archived_at: null }
    const saved = await ChatModel.update(
      getAuth(req),
      req.params.id as string,
      changes
    )
    res.json(saved ? {} : { error: "No pudimos archivar la conversación." })
  }

  /** POST /api/chats/:id/move — `{ projectId }` (`null` = fuera de los proyectos). */
  static async move(req: Request, res: Response) {
    const auth = getAuth(req)
    const { projectId } = req.body
    if (projectId && !(await ProjectModel.exists(auth, projectId))) {
      return res.json({ error: "Ese proyecto ya no existe." })
    }
    const saved = await ChatModel.update(auth, req.params.id as string, {
      project_id: projectId
    })
    res.json(saved ? {} : { error: "No pudimos mover la conversación." })
  }

  /**
   * POST /api/chats/:id/permission — `{ mode }`. Si aún no existe (nueva), no
   * hace nada: el modo viaja con el primer mensaje.
   */
  static async permission(req: Request, res: Response) {
    const { mode } = req.body
    if (mode !== "manual" && mode !== "auto") {
      return res.json({ error: "Modo de permisos no válido." })
    }
    const saved = await ChatModel.update(
      getAuth(req),
      req.params.id as string,
      {
        permission_mode: mode
      }
    )
    res.json(saved ? {} : { error: SAVE_ERROR })
  }

  /** DELETE /api/chats/:id — con sus adjuntos (los mensajes se borran en cascada). */
  static async delete(req: Request, res: Response) {
    const auth = getAuth(req)
    const id = req.params.id as string
    await AttachmentModel.deleteChat(auth, id)
    const deleted = await ChatModel.delete(auth, id)
    res.json(deleted ? {} : { error: "No pudimos borrar la conversación." })
  }

  /** DELETE /api/chats — TODAS, con sus mensajes y archivos. */
  static async deleteAll(req: Request, res: Response) {
    const auth = getAuth(req)
    for (const chatId of await AttachmentModel.listChatFolders(auth)) {
      await AttachmentModel.deleteChat(auth, chatId)
    }
    const deleted = await ChatModel.deleteAll(auth)
    if (!deleted)
      return res.json({ error: "No pudimos borrar las conversaciones." })
    res.json({ message: "Se borraron todas tus conversaciones." })
  }

  /** POST /api/chats/:id/messages — guarda (o reemplaza) un mensaje y sube el chat. */
  static async saveMessage(req: Request, res: Response) {
    const auth = getAuth(req)
    const id = req.params.id as string
    await MessageModel.save(auth, id, req.body.message as ChatMessage)
    await ChatModel.touch(auth, id)
    res.json({})
  }

  /**
   * POST /api/chats/:id/rewind — al editar un mensaje: lo borra con todo lo
   * que vino después y devuelve sus adjuntos guardados.
   */
  static async rewind(req: Request, res: Response) {
    res.json(
      await MessageModel.rewind(
        getAuth(req),
        req.params.id as string,
        req.body.messageId
      )
    )
  }

  /** DELETE /api/chats/:id/last-answer — al regenerar: las versiones de la respuesta borrada. */
  static async deleteLastAnswer(req: Request, res: Response) {
    res.json(await deleteLastAnswer(getAuth(req), req.params.id as string))
  }

  /** GET /api/chats/:id/share — `{ shareId }` (null si no se comparte). */
  static async shareId(req: Request, res: Response) {
    const shareId = await ChatModel.findShareId(
      getAuth(req),
      req.params.id as string
    )
    res.json({ shareId: shareId ?? null })
  }

  /** POST /api/chats/:id/share — crea el enlace público (o devuelve el que tiene). */
  static async share(req: Request, res: Response) {
    const auth = getAuth(req)
    const id = req.params.id as string
    const current = await ChatModel.findShareId(auth, id)
    if (current === undefined) {
      return res.json({ error: "Esta conversación aún no está guardada." })
    }
    if (current) return res.json({ shareId: current })

    const shareId = crypto.randomUUID()
    const saved = await ChatModel.update(auth, id, { share_id: shareId })
    res.json(saved ? { shareId } : { error: "No pudimos crear el enlace." })
  }

  /** DELETE /api/chats/:id/share — corta el enlace público. */
  static async unshare(req: Request, res: Response) {
    const saved = await ChatModel.update(
      getAuth(req),
      req.params.id as string,
      {
        share_id: null
      }
    )
    res.json(saved ? {} : { error: "No pudimos dejar de compartirla." })
  }

  /** GET /api/shared/:shareId (pública) — `null` si el enlace no existe o se cortó. */
  static async shared(req: Request, res: Response) {
    const shareId = req.params.shareId as string
    if (!SHARE_ID.test(shareId)) return res.json(null)
    const row = await ChatModel.findShared(shareId)
    // El mismo enlace sirve para una conversación de Work: su copia ya se
    // guardó limpia (`WorkShareBody`).
    if (!row) {
      const work = await WorkShareModel.findShared(shareId)
      return res.json(
        work && {
          kind: "work",
          title: work.title,
          updatedAt: work.updated_at,
          messages: work.messages
        }
      )
    }

    res.json({
      title: row.title,
      updatedAt: row.updated_at,
      messages: row.messages.map((message) => ({
        id: message.id,
        role: message.role,
        parts: shareableParts(message.parts as ChatMessage["parts"]),
        metadata: {
          model: message.model ?? undefined,
          createdAt: message.created_at
        }
      }))
    })
  }

  /** GET /api/chats/export — todas en texto (sin adjuntos ni herramientas). */
  static async export(req: Request, res: Response) {
    const auth = getAuth(req)
    const [chats, messages] = await Promise.all([
      allPages((from, to) => ChatModel.page(auth, from, to)),
      allPages((from, to) => MessageModel.page(auth, from, to))
    ])

    res.json(
      chats.map((chat) => ({
        title: chat.title,
        createdAt: chat.created_at,
        project: chat.project?.name ?? null,
        messages: messages
          .filter((message) => message.chat_id === chat.id)
          .map((message) => ({
            role: message.role,
            text: messageText({
              id: "",
              role: message.role as ChatMessage["role"],
              parts: message.parts as ChatMessage["parts"]
            }),
            createdAt: message.created_at,
            model: (message.metadata as ChatMessage["metadata"])?.model
          }))
          .filter((message) => message.text.trim() !== "")
      }))
    )
  }

  /** POST /api/chats/import — `{ chats }` traídas de ChatGPT o Claude. */
  static async import(req: Request, res: Response) {
    const auth = getAuth(req)
    const parsed = importSchema.safeParse(req.body.chats)
    if (!parsed.success) {
      return res.json({ error: "El archivo trae datos que no reconocemos." })
    }

    const rows = parsed.data.map((chat) => ({
      chat: {
        id: crypto.randomUUID(),
        title: chat.title,
        created_at: chat.createdAt,
        updated_at: chat.messages.at(-1)?.createdAt ?? chat.createdAt
      },
      messages: chat.messages
    }))

    const saved = await ChatModel.insertMany(
      auth,
      rows.map((row) => row.chat)
    )
    if (!saved)
      return res.json({ error: "No pudimos guardar las conversaciones." })

    const savedMessages = await MessageModel.insertMany(
      auth,
      rows.flatMap(({ chat, messages }) =>
        messages.map((message) => ({
          id: crypto.randomUUID(),
          chat_id: chat.id,
          role: message.role,
          parts: [{ type: "text", text: message.text }] as Json,
          metadata: message.model ? { model: message.model } : null,
          created_at: message.createdAt
        }))
      )
    )
    if (!savedMessages) {
      // Sin sus mensajes no sirven: se quitan para no dejar chats vacíos.
      await ChatModel.deleteMany(
        auth,
        rows.map((row) => row.chat.id)
      )
      return res.json({ error: "No pudimos guardar los mensajes." })
    }
    res.json({ imported: rows.length })
  }

  /**
   * POST /api/chats/browser-turn — un modelo del navegador escribe la
   * respuesta en el equipo de la persona: aquí se hace lo demás (guardar la
   * pregunta, el historial y las instrucciones, sin herramientas).
   */
  static async prepareBrowserTurn(req: Request, res: Response) {
    const auth = getAuth(req)
    const message = req.body.message as ChatMessage
    if (message.parts.some((part) => part.type === "file")) {
      return res.json({ error: "Los modelos del navegador solo leen texto." })
    }

    const profile = await getProfile(auth)
    if (!profile) return res.json({ error: NO_SESSION })

    const turn = await prepareTurn(auth, {
      ...req.body,
      message,
      profile,
      canUseTools: false,
      // Los documentos de un proyecto se buscan con tus claves si las hay.
      credentials: await ProviderKeyModel.list(auth)
    })
    if (!turn) return res.json({ error: "No encontramos esta conversación." })

    const history = toTranscript(turn.messages)
      .filter((line) => line.text.trim())
      .map((line) => ({ role: line.role, content: line.text }))
    res.json({ system: turn.system, history, versions: turn.versions })
  }

  /** POST /api/chats/browser-turn/finish — guarda la respuesta y su uso (gratis). */
  static async finishBrowserTurn(req: Request, res: Response) {
    const auth = getAuth(req)
    const chatId = req.body.chatId as string
    const answer = req.body.message as ChatMessage
    if (answer.role === "assistant" && hasContent(answer)) {
      await MessageModel.save(auth, chatId, answer)
      await ChatModel.touch(auth, chatId)
      await recordUsage(auth, answer.metadata?.model ?? "browser", {
        usage: answer.metadata?.usage,
        cost: 0
      })
    }
    res.json({})
  }
}

/** Pide página tras página hasta la última. */
async function allPages<T>(
  query: (from: number, to: number) => PromiseLike<T[] | null>
): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE) {
    const data = await query(from, from + PAGE - 1)
    rows.push(...(data ?? []))
    if (!data || data.length < PAGE) return rows
  }
}
