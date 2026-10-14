import { notFound, redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { Review, getReviewQueue } from "@/features/plugins"
import { loadShell } from "@/features/shell/server"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Revisión de extensiones",
  description: "Aprobar o rechazar extensiones de la comunidad.",
  noindex: true
})

// Solo para administradores; para el resto la página no existe.
export default async function ReviewPage() {
  const shell = await loadShell()
  if (!shell) redirect(SITE.routes.signIn)
  if (!shell.profile.isAdmin) notFound()

  const queue = await getReviewQueue()

  return (
    <Review
      shell={shell}
      queue={queue}
    />
  )
}
