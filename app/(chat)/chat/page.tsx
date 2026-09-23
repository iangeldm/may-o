import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { Chat, getChats } from "@/features/chat"
import { getProfile } from "@/features/user"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Chat",
  description: "Chatea gratis con modelos de IA.",
  noindex: true
})

// Conversación nueva: se guarda al llegar la primera respuesta.
export default async function NewChatPage() {
  const profile = await getProfile()
  if (!profile) redirect(SITE.routes.signIn)

  const chats = await getChats()

  return (
    <Chat
      initialMessages={[]}
      chats={chats}
      profile={profile}
    />
  )
}
