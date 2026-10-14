import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { Chat } from "@/features/chat"
import { getProject } from "@/features/projects"
import { loadShell } from "@/features/shell/server"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Chat",
  description: "Chatea gratis con modelos de IA.",
  noindex: true
})

/*
 * Conversación nueva: se guarda al llegar la primera respuesta.
 * Con ?project=<id> nace dentro de ese proyecto (y, si se empezó en la página
 * del proyecto, envía ese primer mensaje).
 * En el escritorio, ?q=<pregunta> llega del invocador rápido y se envía al
 * abrir; ?n= cambia en cada pedido para empezar otra conversación nueva.
 */
export default async function NewChatPage({
  searchParams
}: {
  searchParams: Promise<{ project?: string; q?: string; n?: string }>
}) {
  const shell = await loadShell()
  if (!shell) redirect(SITE.routes.signIn)

  const { project: projectId, q, n } = await searchParams
  const project = projectId ? await getProject(projectId) : null

  return (
    <Chat
      key={n}
      shell={shell}
      quickPrompt={q}
      initialMessages={[]}
      project={project && { id: project.id, name: project.name }}
    />
  )
}
