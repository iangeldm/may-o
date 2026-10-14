import { cache } from "react"
import { notFound } from "next/navigation"
import { SITE } from "@/config/site"
import { SharedConversation, getSharedChat } from "@/features/chat"
import { buildMetadata } from "@/libs/seo"

interface SharePageProps {
  params: Promise<{ id: string }>
}

// Una sola consulta aunque la pidan los metadatos y la página.
const loadSharedChat = cache(getSharedChat)

// Pública pero fuera de los buscadores: solo la ve quien tiene el enlace.
export async function generateMetadata({ params }: SharePageProps) {
  const chat = await loadSharedChat((await params).id)
  return buildMetadata({
    title: chat?.title ?? "Conversación compartida",
    description: `Una conversación compartida desde ${SITE.brand.name}.`,
    noindex: true
  })
}

/** Una conversación compartida por enlace (sin sesión, solo lectura). */
export default async function SharePage({ params }: SharePageProps) {
  const chat = await loadSharedChat((await params).id)
  if (!chat) notFound()

  return <SharedConversation chat={chat} />
}
