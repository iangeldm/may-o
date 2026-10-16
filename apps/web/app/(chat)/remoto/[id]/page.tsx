import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { RemoteThread } from "@/features/remote"
import { loadShell } from "@/features/shell/server"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Tu servidor",
  description: "Habla con tu agente en tu propio servidor de May-O.",
  noindex: true
})

export default async function RemoteThreadPage({
  params
}: {
  params: Promise<{ id: string }>
}) {
  const shell = await loadShell()
  if (!shell) redirect(SITE.routes.signIn)

  const { id } = await params
  return (
    <RemoteThread
      shell={shell}
      threadId={id}
    />
  )
}
