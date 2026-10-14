import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { Projects, getProjects } from "@/features/projects"
import { loadShell } from "@/features/shell/server"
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
  const shell = await loadShell()
  if (!shell) redirect(SITE.routes.signIn)

  const { new: startCreating } = await searchParams
  const projects = await getProjects()

  return (
    <Projects
      shell={shell}
      projects={projects}
      startCreating={startCreating === "1"}
    />
  )
}
