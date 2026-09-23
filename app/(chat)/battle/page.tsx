import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { Battle } from "@/features/battle-ai"
import { getChats } from "@/features/chat"
import { getProfile } from "@/features/user"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Batalla de modelos",
  description: "Compara varios modelos de IA con el mismo prompt.",
  noindex: true
})

export default async function BattlePage() {
  const profile = await getProfile()
  if (!profile) redirect(SITE.routes.signIn)

  const chats = await getChats()

  return (
    <Battle
      profile={profile}
      chats={chats}
    />
  )
}
