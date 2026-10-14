import { Router } from "express"
import { ChatsController } from "@/controllers/chats.controller"
import { validate } from "@/middlewares/validate.middleware"
import {
  BrowserTurnBody,
  CreateChatBody,
  FinishBrowserTurnBody,
  FlagBody,
  ImportBody,
  MoveBody,
  PermissionBody,
  RenameBody,
  RewindBody,
  SaveMessageBody
} from "@/validators/chats.schema"
import { ChatParams } from "@/validators/common.schema"

/** /api/chats: las conversaciones guardadas de quien llama. */
export const chatsRoutes = Router()

const byId = validate({ params: ChatParams })

chatsRoutes.get("/", ChatsController.list)
chatsRoutes.post(
  "/",
  validate({ body: CreateChatBody }),
  ChatsController.create
)
chatsRoutes.delete("/", ChatsController.deleteAll)
chatsRoutes.get("/archived", ChatsController.archived)
chatsRoutes.get("/search", ChatsController.search)
chatsRoutes.get("/export", ChatsController.export)
chatsRoutes.post(
  "/import",
  validate({ body: ImportBody }),
  ChatsController.import
)
chatsRoutes.post(
  "/browser-turn",
  validate({ body: BrowserTurnBody }),
  ChatsController.prepareBrowserTurn
)
chatsRoutes.post(
  "/browser-turn/finish",
  validate({ body: FinishBrowserTurnBody }),
  ChatsController.finishBrowserTurn
)

chatsRoutes.get("/:id", byId, ChatsController.show)
chatsRoutes.patch(
  "/:id",
  validate({ params: ChatParams, body: RenameBody }),
  ChatsController.rename
)
chatsRoutes.delete("/:id", byId, ChatsController.delete)
chatsRoutes.get("/:id/messages", byId, ChatsController.messages)
chatsRoutes.post(
  "/:id/messages",
  validate({ params: ChatParams, body: SaveMessageBody }),
  ChatsController.saveMessage
)
chatsRoutes.post(
  "/:id/pin",
  validate({ params: ChatParams, body: FlagBody }),
  ChatsController.pin
)
chatsRoutes.post(
  "/:id/archive",
  validate({ params: ChatParams, body: FlagBody }),
  ChatsController.archive
)
chatsRoutes.post(
  "/:id/move",
  validate({ params: ChatParams, body: MoveBody }),
  ChatsController.move
)
chatsRoutes.post(
  "/:id/permission",
  validate({ params: ChatParams, body: PermissionBody }),
  ChatsController.permission
)
chatsRoutes.post(
  "/:id/rewind",
  validate({ params: ChatParams, body: RewindBody }),
  ChatsController.rewind
)
chatsRoutes.delete("/:id/last-answer", byId, ChatsController.deleteLastAnswer)
chatsRoutes.get("/:id/share", byId, ChatsController.shareId)
chatsRoutes.post("/:id/share", byId, ChatsController.share)
chatsRoutes.delete("/:id/share", byId, ChatsController.unshare)
