import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { loadShell } from "@/features/shell/server"
import { WorkActivityScreen, WorkSpace } from "@/features/work"
import {
  localWorkAvailable,
  readActivity,
  readIndex
} from "@/features/work/server"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Actividad",
  description: "Lo que hizo el agente de May-O en este equipo.",
  noindex: true
})

/** /actividad: línea de tiempo del agente (con volver atrás) y trabajos programados. */
export default async function ActivityPage() {
  if (!localWorkAvailable()) redirect(SITE.routes.chat)
  const shell = await loadShell({ offline: true })
  if (!shell) redirect(SITE.routes.signIn)

  const [activity, index] = await Promise.all([
    readActivity(shell.profile.id),
    readIndex(shell.profile.id)
  ])

  return (
    <WorkSpace
      shell={shell}
      index={index}
      activeId="activity"
    >
      <WorkActivityScreen activity={activity} />
    </WorkSpace>
  )
}
