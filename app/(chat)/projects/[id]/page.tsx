import { notFound, redirect } from "next/navigation"
import { SITE } from "@/config/site"
import {
  ProjectDetail,
  getProject,
  getProjectChats,
  getProjectFiles
} from "@/features/projects"
import { loadShell } from "@/features/shell/server"
import { getSkills } from "@/features/skills"
import { getProjectSkills } from "@/features/skills/actions/get-project-skills"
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

  const shell = await loadShell()
  if (!shell) redirect(SITE.routes.signIn)

  const project = await getProject(id)
  if (!project) notFound()

  const [files, projectChats, skills, projectSkillIds] = await Promise.all([
    getProjectFiles(id),
    getProjectChats(id),
    getSkills(),
    getProjectSkills(id)
  ])

  return (
    <ProjectDetail
      shell={shell}
      project={project}
      files={files}
      projectChats={projectChats}
      skills={skills}
      projectSkillIds={projectSkillIds}
    />
  )
}
