import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { loadFrame } from "@/connectors/load-frame"
import { ProjectsConnector } from "@/connectors/pages/projects"
import { getProjects } from "@/features/projects"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Proyectos",
  description: "Conversaciones con instrucciones, documentos y memoria.",
  noindex: true
})

// Con ?new=1 (el "+" del sidebar) abre el cuadro para crear un proyecto.
export default async function ProjectsPage({
  searchParams
}: {
  searchParams: Promise<{ new?: string }>
}) {
  const frame = await loadFrame()
  if (!frame) redirect(SITE.routes.signIn)

  const { new: startCreating } = await searchParams
  const projects = await getProjects()

  return (
    <ProjectsConnector
      frame={frame}
      projects={projects}
      startCreating={startCreating === "1"}
    />
  )
}
