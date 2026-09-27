"use client"

import { useState } from "react"
import { PlusIcon } from "lucide-react"
import { PageBar } from "@/components/page-bar"
import { AppShell, type ShellData } from "@/features/shell"
import { NewProjectDialog } from "../components/list/new-project-dialog"
import { ProjectCard } from "../components/list/project-card"
import { ProjectsEmpty } from "../components/list/projects-empty"
import type { ProjectSummary } from "../types"

interface ProjectsProps {
  shell: ShellData
  projects: ProjectSummary[]
  /** Abrir de una vez el cuadro de nuevo proyecto (el "+" del sidebar). */
  startCreating?: boolean
}

/** /projects: la grilla de proyectos y el cuadro para crear uno. */
export function Projects({
  shell,
  projects,
  startCreating = false
}: ProjectsProps) {
  const [creating, setCreating] = useState(startCreating)

  return (
    <AppShell data={shell}>
      {(frame) => (
        <main className="flex min-w-0 flex-1 flex-col overflow-y-auto">
          <PageBar onOpenSidebar={frame.openSidebar}>
            <p className="truncate font-medium">Proyectos</p>
          </PageBar>

          <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pt-4 pb-12 md:px-6 md:pt-8">
            <header className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-5xl">
                  Proyectos
                </h1>
                <p className="mt-2 max-w-xl text-muted-foreground">
                  Conversaciones con las mismas instrucciones, documentos y
                  memoria.
                </p>
              </div>
              {projects.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCreating(true)}
                  className="flex h-10 items-center gap-2 rounded-lg bg-foreground px-4 text-sm font-medium text-background transition-opacity hover:opacity-85"
                >
                  <PlusIcon className="size-4" />
                  Nuevo proyecto
                </button>
              )}
            </header>

            {projects.length === 0 ? (
              <ProjectsEmpty onCreate={() => setCreating(true)} />
            ) : (
              <div className="grid gap-3 rounded-[28px] bg-sidebar p-3 sm:grid-cols-2 md:p-4 lg:grid-cols-3">
                {projects.map((project) => (
                  <ProjectCard
                    key={project.id}
                    project={project}
                  />
                ))}
              </div>
            )}
          </div>

          <NewProjectDialog
            open={creating}
            onOpenChange={setCreating}
          />
        </main>
      )}
    </AppShell>
  )
}
