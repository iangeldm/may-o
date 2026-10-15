import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { loadShell } from "@/features/shell/server"
import { WorkConversation, WorkOnboarding, WorkSpace } from "@/features/work"
import {
  defaultWorkPermission,
  localWorkAvailable,
  readIndex
} from "@/features/work/server"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Work",
  description: "El agente de May-O que trabaja en tu PC.",
  noindex: true
})

/*
 * Work: una conversación nueva en un proyecto (?project=<id>; si no, el de la
 * conversación más reciente). Sin proyectos, elegir la primera carpeta. El id
 * nace aquí: cada visita es una conversación nueva.
 */
export default async function WorkPage({
  searchParams
}: {
  searchParams: Promise<{ project?: string }>
}) {
  if (!localWorkAvailable()) redirect(SITE.routes.chat)
  const shell = await loadShell({ offline: true })
  if (!shell) redirect(SITE.routes.signIn)

  const [index, permissionMode] = await Promise.all([
    readIndex(shell.profile.id),
    defaultWorkPermission()
  ])
  const { project: wanted } = await searchParams
  const recent = index.threads.find((thread) => thread.projectId)?.projectId
  const project =
    index.projects.find((item) => item.id === wanted) ??
    index.projects.find((item) => item.id === recent) ??
    index.projects[0]

  const threadId = crypto.randomUUID()
  const { profile } = shell

  return (
    <WorkSpace
      shell={shell}
      index={index}
      activeId={threadId}
      activeProjectId={project?.id}
    >
      {project ? (
        <WorkConversation
          key={threadId}
          threadId={threadId}
          initialMessages={[]}
          permissionMode={permissionMode}
          projectId={project.id}
          worktree={null}
          defaultModel={profile.defaultModel}
          defaultEffort={profile.defaultEffort}
          hasProvider={profile.providers.length > 0}
        />
      ) : (
        <WorkOnboarding />
      )}
    </WorkSpace>
  )
}
