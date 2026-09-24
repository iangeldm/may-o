"use client"

import type { ComponentProps } from "react"
import { AppShell, type FrameData } from "@/connectors/app-shell"
import { ProjectDetail } from "@/features/projects"
import { setProjectSkills } from "@/features/skills"

type ProjectConnectorProps = { frame: FrameData } & Omit<
  ComponentProps<typeof ProjectDetail>,
  "onOpenSidebar" | "onSaveSkills"
>

/**
 * /projects/<id>: el proyecto dentro del marco. Une proyectos ⇄ skills: la
 * tarjeta de skills guarda con la acción de la feature skills.
 */
export function ProjectConnector({ frame, ...screen }: ProjectConnectorProps) {
  return (
    <AppShell {...frame}>
      {(shell) => (
        <ProjectDetail
          {...screen}
          onOpenSidebar={shell.openSidebar}
          onSaveSkills={(skillIds) =>
            setProjectSkills(screen.project.id, skillIds)
          }
        />
      )}
    </AppShell>
  )
}
