"use client"

import { useState } from "react"

/** Empieza abierto el proyecto de la conversación o de la página actual. */
export function useExpandedProjects(initialOpen: string | null) {
  const [open, setOpen] = useState<string[]>(initialOpen ? [initialOpen] : [])

  function toggle(projectId: string) {
    setOpen((current) =>
      current.includes(projectId)
        ? current.filter((id) => id !== projectId)
        : [...current, projectId]
    )
  }

  function expand(projectId: string) {
    setOpen((current) =>
      current.includes(projectId) ? current : [...current, projectId]
    )
  }

  return {
    isOpen: (projectId: string) => open.includes(projectId),
    toggle,
    expand
  }
}

export type ExpandedProjects = ReturnType<typeof useExpandedProjects>
