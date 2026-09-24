"use client"

import type { ComponentProps } from "react"
import { AppShell, type FrameData } from "@/connectors/app-shell"
import { Projects } from "@/features/projects"

type ProjectsConnectorProps = { frame: FrameData } & Omit<
  ComponentProps<typeof Projects>,
  "onOpenSidebar"
>

/** /projects: la grilla de proyectos dentro del marco. */
export function ProjectsConnector({
  frame,
  ...screen
}: ProjectsConnectorProps) {
  return (
    <AppShell {...frame}>
      {(shell) => (
        <Projects
          {...screen}
          onOpenSidebar={shell.openSidebar}
        />
      )}
    </AppShell>
  )
}
