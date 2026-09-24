import { notFound, redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { loadFrame } from "@/connectors/load-frame"
import { ProjectConnector } from "@/connectors/pages/project"
import {
  getProject,
  getProjectChats,
  getProjectFiles
} from "@/features/projects"
import { getSkills } from "@/features/skills"
import { getProjectSkills } from "@/features/skills/server"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Proyecto",
  description: "Conversaciones con instrucciones, documentos y memoria.",
  noindex: true
})

// Un proyecto. Si no existe o es de otra persona: 404.
export default async function ProjectPage({
  params
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params

  const frame = await loadFrame()
  if (!frame) redirect(SITE.routes.signIn)

  const project = await getProject(id)
  if (!project) notFound()

  const [files, projectChats, skills, projectSkillIds] = await Promise.all([
    getProjectFiles(id),
    getProjectChats(id),
    getSkills(),
    getProjectSkills(id)
  ])

  return (
    <ProjectConnector
      frame={frame}
      project={project}
      files={files}
      projectChats={projectChats}
      skills={skills}
      projectSkillIds={projectSkillIds}
    />
  )
}
