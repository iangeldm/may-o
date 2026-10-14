import { z } from "zod"
import { message } from "./chat.schema"
import { clientId, uuid } from "./common.schema"

/*
 * Las rutas de /api/chats (lo que eran las server actions del chat). Las
 * reglas con mensaje propio (largo del nombre, modo de permisos…) las revisa
 * el controller, que responde un `ActionResult` como la web.
 */

export const SearchQuery = z.object({ q: z.string().default("") })

export const CreateChatBody = z.object({
  id: clientId,
  title: z.string().max(200).default(""),
  projectId: uuid.nullish().transform((value) => value ?? null),
  permissionMode: z.enum(["manual", "auto"]).default("manual")
})

export const RenameBody = z.object({ title: z.string().default("") })

export const FlagBody = z.object({ value: z.boolean() })

export const MoveBody = z.object({
  projectId: uuid.nullish().transform((value) => value ?? null)
})

export const PermissionBody = z.object({ mode: z.string() })

export const RewindBody = z.object({ messageId: clientId })

export const SaveMessageBody = z.object({ message })

/** Lo de `/api/chat` antes de responder, sin lo que pone el servidor. */
export const BrowserTurnBody = z.object({
  id: clientId,
  message,
  trigger: z
    .enum(["submit-message", "regenerate-message"])
    .default("submit-message"),
  projectId: uuid.nullish().transform((value) => value ?? undefined),
  permissionMode: z.enum(["manual", "auto"]).optional(),
  skillId: uuid.nullish().transform((value) => value ?? undefined),
  edit: z.boolean().optional(),
  voice: z.boolean().optional()
})

export const FinishBrowserTurnBody = z.object({ chatId: clientId, message })

/** Lo trae un archivo de otra app: se valida en el controller (mensaje propio). */
export const ImportBody = z.object({ chats: z.unknown() })

export const ShareParams = z.object({ shareId: z.string().max(100) })

export type CreateChatBody = z.infer<typeof CreateChatBody>
export type BrowserTurnBody = z.infer<typeof BrowserTurnBody>
