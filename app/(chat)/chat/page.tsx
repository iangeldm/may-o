import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { loadFrame } from "@/connectors/load-frame"
import { ChatConnector } from "@/connectors/pages/chat"
import { getProject } from "@/features/projects"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Chat",
  description: "Chatea gratis con modelos de IA.",
  noindex: true
})

// Conversación nueva: se guarda al llegar la primera respuesta.
// Con ?project=<id> nace dentro de ese proyecto; con ?q=<texto> se envía sola
// (el cuadro rápido de la página del proyecto).
export default async function NewChatPage({
  searchParams
}: {
  searchParams: Promise<{ project?: string; q?: string }>
}) {
  const frame = await loadFrame()
  if (!frame) redirect(SITE.routes.signIn)

  const { project: projectId, q } = await searchParams
  const project = projectId ? await getProject(projectId) : null

  return (
    <ChatConnector
      frame={frame}
      initialMessages={[]}
      project={project && { id: project.id, name: project.name }}
      initialPrompt={q}
    />
  )
}
