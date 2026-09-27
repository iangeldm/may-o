import { notFound, redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { Chat, getChat, getMessages } from "@/features/chat"
import { loadShell } from "@/features/shell/server"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Chat",
  description: "Chatea gratis con modelos de IA.",
  noindex: true
})

// Conversación guardada. Si no existe o es de otra persona: 404.
export default async function ChatPage({
  params
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params

  const shell = await loadShell()
  if (!shell) redirect(SITE.routes.signIn)

  const chat = await getChat(id)
  if (!chat) notFound()

  const messages = await getMessages(id)

  return (
    <Chat
      key={chat.id}
      shell={shell}
      chatId={chat.id}
      initialMessages={messages}
      project={chat.project}
      permissionMode={chat.permissionMode}
    />
  )
}
