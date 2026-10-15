import { notFound, redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { loadShell } from "@/features/shell/server"
import { VOICE_THREAD_ID, WorkConversation, WorkSpace } from "@/features/work"
import {
  getThread,
  localWorkAvailable,
  readIndex,
  readMessages
} from "@/features/work/server"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Work",
  description: "El agente de May-O que trabaja en tu PC.",
  noindex: true
})

// Una conversación de Work guardada en este equipo, o la de la voz («voz»).
export default async function WorkThreadPage({
  params
}: {
  params: Promise<{ id: string }>
}) {
  if (!localWorkAvailable()) redirect(SITE.routes.chat)
  const shell = await loadShell({ offline: true })
  if (!shell) redirect(SITE.routes.signIn)

  const { id } = await params
  const userId = shell.profile.id
  const thread = await getThread(userId, id)
  if (!thread) notFound()

  const [index, messages] = await Promise.all([
    readIndex(userId),
    readMessages(userId, id)
  ])
  const { profile } = shell

  return (
    <WorkSpace
      shell={shell}
      index={index}
      activeId={id}
    >
      <WorkConversation
        key={id}
        threadId={id}
        initialMessages={messages}
        permissionMode={thread.permissionMode}
        projectId={id === VOICE_THREAD_ID ? null : thread.projectId}
        worktree={thread.worktree}
        defaultModel={profile.defaultModel}
        defaultEffort={profile.defaultEffort}
        hasProvider={profile.providers.length > 0}
      />
    </WorkSpace>
  )
}
