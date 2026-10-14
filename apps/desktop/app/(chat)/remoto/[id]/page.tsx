import { notFound, redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { RemoteConversation, RemoteHome } from "@/features/remote"
import {
  getRemoteMe,
  getRemoteThread,
  readRemote
} from "@/features/remote/server"
import { loadShell } from "@/features/shell/server"
import { WorkSpace } from "@/features/work"
import { localWorkAvailable, readIndex } from "@/features/work/server"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Tu servidor",
  description: "Habla con el agente de tu servidor de May-O.",
  noindex: true
})

// Una conversación con el agente de tu servidor: sus mensajes viven allá.
export default async function RemoteThreadPage({
  params
}: {
  params: Promise<{ id: string }>
}) {
  if (!localWorkAvailable()) redirect(SITE.routes.chat)
  const shell = await loadShell({ offline: true })
  if (!shell) redirect(SITE.routes.signIn)
  const remote = await readRemote()
  if (!remote) redirect(SITE.routes.remote)

  const { id } = await params
  const index = await readIndex(shell.profile.id)
  const loaded = await Promise.all([getRemoteThread(id), getRemoteMe()]).catch(
    (failure: Error) => failure
  )
  if (loaded instanceof Error) {
    return (
      <WorkSpace
        shell={shell}
        index={index}
        activeId="remote"
      >
        <RemoteHome
          serverName={remote.name}
          threads={[]}
          error={loaded.message}
        />
      </WorkSpace>
    )
  }
  const [found, me] = loaded
  if (!found) notFound()

  return (
    <WorkSpace
      shell={shell}
      index={index}
      activeId="remote"
    >
      <RemoteConversation
        key={id}
        threadId={id}
        title={found.thread.title}
        initialMessages={found.messages}
        permissionMode={found.thread.permissionMode}
        modelId={me.settings.model}
        serverName={remote.name}
        running={found.running}
      />
    </WorkSpace>
  )
}
