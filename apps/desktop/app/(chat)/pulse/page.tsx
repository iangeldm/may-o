import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { PulseDashboard, getPulse } from "@/features/assistant"
import { loadShell } from "@/features/shell/server"
import { WorkSpace } from "@/features/work"
import { localWorkAvailable, readIndex } from "@/features/work/server"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Pulso",
  description: "Las métricas del asistente de voz de May-O Desktop.",
  noindex: true
})

/**
 * /pulse: reflejo, tiempo devuelto, autonomía, oído fino y ritmo del
 * asistente. Vive en Work: sus datos están solo en este equipo.
 */
export default async function PulsePage() {
  if (!localWorkAvailable()) redirect(SITE.routes.chat)
  const shell = await loadShell({ offline: true })
  if (!shell) redirect(SITE.routes.signIn)

  const [pulse, index] = await Promise.all([
    getPulse(),
    readIndex(shell.profile.id)
  ])
  if (!pulse) redirect(SITE.routes.signIn)

  return (
    <WorkSpace
      shell={shell}
      index={index}
      activeId="pulse"
    >
      <PulseDashboard pulse={pulse} />
    </WorkSpace>
  )
}
