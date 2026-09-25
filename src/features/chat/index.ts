// Lo que `app/` y otras features usan del chat.
export { AppShell, type Shell } from "./sections/app-shell"
export { Chat } from "./sections/chat"
export { ChatStarter } from "./sections/chat-starter"
export { getChat } from "./actions/get-chat"
export { getMessages } from "./actions/get-messages"
export type { ChatMessage, ChatProject, ChatSummary, ShellData } from "./types"
