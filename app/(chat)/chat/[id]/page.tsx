import { notFound, redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { Chat, getChat, getChats, getMessages } from "@/features/chat"
import { getProfile } from "@/features/user"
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

  const profile = await getProfile()
  if (!profile) redirect(SITE.routes.signIn)

  const chat = await getChat(id)
  if (!chat) notFound()

  const [chats, messages] = await Promise.all([getChats(), getMessages(id)])

  return (
    <Chat
      key={chat.id}
      chatId={chat.id}
      initialMessages={messages}
      chats={chats}
      profile={profile}
    />
  )
}
