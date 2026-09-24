import { notFound, redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { loadFrame } from "@/connectors/load-frame"
import { ReviewConnector } from "@/connectors/pages/review"
import { getReviewQueue } from "@/features/plugins"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Revisión de extensiones",
  description: "Aprobar o rechazar extensiones de la comunidad.",
  noindex: true
})

// Solo para administradores; para el resto la página no existe.
export default async function ReviewPage() {
  const frame = await loadFrame()
  if (!frame) redirect(SITE.routes.signIn)
  if (!frame.profile.isAdmin) notFound()

  const queue = await getReviewQueue()

  return (
    <ReviewConnector
      frame={frame}
      queue={queue}
    />
  )
}
