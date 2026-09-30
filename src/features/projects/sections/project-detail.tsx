"use client"

import Link from "next/link"
import { ChevronRightIcon } from "lucide-react"
import { PageBar } from "@/components/page-bar"
import { SITE } from "@/config/site"
import { ChatStarter } from "@/features/chat"
import { AppShell, type ShellData } from "@/features/shell"
import type { Skill } from "@/features/skills"
import { FilesCard } from "../components/detail/files-card"
import { InstructionsCard } from "../components/detail/instructions-card"
import { MemoryCard } from "../components/detail/memory-card"
import { ProjectChats } from "../components/detail/project-chats"
import { ProjectHeader } from "../components/detail/project-header"
import { SkillsCard } from "../components/detail/skills-card"
import type { Project, ProjectChat, ProjectFile } from "../types"

interface ProjectDetailProps {
  shell: ShellData
  project: Project
  files: ProjectFile[]
  projectChats: ProjectChat[]
  skills: Skill[]
  projectSkillIds: string[]
}

export function ProjectDetail({
  shell,
  project,
  files,
  projectChats,
  skills,
  projectSkillIds
}: ProjectDetailProps) {
  return (
    <AppShell data={shell}>
      {(frame) => (
        <main className="flex min-w-0 flex-1 flex-col overflow-y-auto">
          <PageBar onOpenSidebar={frame.openSidebar}>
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
              <ChatStarter
                projectId={project.id}
                profile={shell.profile}
                models={frame.models}
                failedProviders={frame.failedProviders}
                onNeedKey={() => frame.openSettings("providers")}
                onOpenSettings={frame.openSettings}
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
                projectId={project.id}
                onOpenSkills={(scope) => frame.openSettings("skills", scope)}
              />
              <MemoryCard
                projectId={project.id}
                memory={project.memory}
                updatedAt={project.memoryUpdatedAt}
              />
            </aside>
          </div>
        </main>
      )}
    </AppShell>
  )
}
