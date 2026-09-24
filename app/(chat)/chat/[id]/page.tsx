import { notFound, redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { loadFrame } from "@/connectors/load-frame"
import { ChatConnector } from "@/connectors/pages/chat"
import { getChat, getMessages } from "@/features/chat"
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

  const frame = await loadFrame()
  if (!frame) redirect(SITE.routes.signIn)

  const chat = await getChat(id)
  if (!chat) notFound()

  const messages = await getMessages(id)

  return (
    <ChatConnector
      key={chat.id}
      frame={frame}
      chatId={chat.id}
      initialMessages={messages}
      project={chat.project}
    />
  )
}
