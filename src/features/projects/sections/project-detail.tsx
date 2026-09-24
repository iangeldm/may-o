"use client"

import Link from "next/link"
import { ChevronRightIcon } from "lucide-react"
import { PageBar } from "@/components/page-bar"
import { SITE } from "@/config/site"
import type { ActionResult } from "@/types/action-result"
import { FilesCard } from "../components/detail/files-card"
import { InstructionsCard } from "../components/detail/instructions-card"
import { MemoryCard } from "../components/detail/memory-card"
import { ProjectChats } from "../components/detail/project-chats"
import { ProjectHeader } from "../components/detail/project-header"
import { QuickChat } from "../components/detail/quick-chat"
import { SkillsCard } from "../components/detail/skills-card"
import type { Project, ProjectChat, ProjectFile, ProjectSkill } from "../types"

interface ProjectDetailProps {
  /** Abre el sidebar (en el celular); lo da el marco. */
  onOpenSidebar: () => void
  project: Project
  files: ProjectFile[]
  projectChats: ProjectChat[]
  /** Todas las skills de la persona y las elegidas para el proyecto. */
  skills: ProjectSkill[]
  projectSkillIds: string[]
  /** Guarda las skills elegidas (lo da la feature skills). */
  onSaveSkills: (skillIds: string[]) => Promise<ActionResult>
}

/**
 * /projects/<id>: a la izquierda, empezar un chat y las conversaciones; a la
 * derecha, lo que comparten (instrucciones, documentos y memoria).
 */
export function ProjectDetail({
  onOpenSidebar,
  project,
  files,
  projectChats,
  skills,
  projectSkillIds,
  onSaveSkills
}: ProjectDetailProps) {
  return (
    <main className="flex min-w-0 flex-1 flex-col overflow-y-auto">
      <PageBar onOpenSidebar={onOpenSidebar}>
        <Link
          href={SITE.routes.projects}
          className="shrink-0 rounded-md px-1.5 py-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          Proyectos
        </Link>
        <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
        <p className="truncate px-1.5 font-medium">{project.name}</p>
      </PageBar>

      <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 pt-4 pb-12 md:px-6 md:pt-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <ProjectHeader project={project} />
          <QuickChat
            projectId={project.id}
            projectName={project.name}
          />
          <section>
            <h2 className="px-3 pb-2 text-xs font-medium text-muted-foreground">
              Conversaciones
            </h2>
            <ProjectChats chats={projectChats} />
          </section>
        </div>

        <aside className="flex flex-col gap-3 self-start rounded-[28px] bg-sidebar p-3">
          <InstructionsCard
            projectId={project.id}
            instructions={project.instructions}
          />
          <FilesCard
            projectId={project.id}
            initialFiles={files}
          />
          <SkillsCard
            skills={skills}
            initialSelected={projectSkillIds}
            onSave={onSaveSkills}
          />
          <MemoryCard
            projectId={project.id}
            memory={project.memory}
            updatedAt={project.memoryUpdatedAt}
          />
        </aside>
      </div>
    </main>
  )
}
