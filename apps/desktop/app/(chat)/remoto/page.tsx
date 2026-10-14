import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { RemoteHome, type RemoteThread } from "@/features/remote"
import { listRemoteThreads, readRemote } from "@/features/remote/server"
import { loadShell } from "@/features/shell/server"
import { WorkSpace } from "@/features/work"
import { localWorkAvailable, readIndex } from "@/features/work/server"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Tu servidor",
  description: "Habla con el agente de tu servidor de May-O.",
  noindex: true
})

// Tus conversaciones con el agente de tu servidor (mayo serve), dentro de Work.
export default async function RemotePage() {
  if (!localWorkAvailable()) redirect(SITE.routes.chat)
  const shell = await loadShell({ offline: true })
  if (!shell) redirect(SITE.routes.signIn)

  const remote = await readRemote()
  let threads: RemoteThread[] = []
  let error: string | null = remote
    ? null
    : "Aún no agregas tu servidor. Hazlo en Configuración → Instancia remota."
  if (remote) {
    threads = await listRemoteThreads().catch((failure: Error) => {
      error = failure.message
      return []
    })
  }

  return (
    <WorkSpace
      shell={shell}
      index={await readIndex(shell.profile.id)}
      activeId="remote"
    >
      <RemoteHome
        serverName={remote?.name ?? null}
        threads={threads}
        error={error}
      />
    </WorkSpace>
  )
}
