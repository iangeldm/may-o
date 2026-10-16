// Lo que `app/` y otras features usan del chat.
export { Chat } from "./sections/chat"
export { ChatStarter } from "./sections/chat-starter"
export { getChat } from "./actions/get-chat"
export { getMessages } from "./actions/get-messages"
export { getSharedChat } from "./actions/get-shared-chat"
export { SharedConversation } from "./sections/shared-conversation"
// Tu servidor (features/remote) dibuja sus conversaciones con las mismas piezas.
export { MessageList } from "./components/messages/message-list"
export type {
  ChatMessage,
  ChatSearchResult,
  PermissionMode,
  PlainChat,
  PlainMessage
} from "./types"
