"use client"

import { deleteProject } from "@/features/projects/actions/delete-project"
import { updateProject } from "@/features/projects/actions/update-project"
import { useSyncedState } from "@/hooks/use-synced-state"
import type { ChatProject } from "../types"

/** Los proyectos del sidebar: renombrar y borrar. */
export function useProjectList(initialProjects: ChatProject[]) {
  const [projects, setProjects] = useSyncedState(initialProjects)

  async function rename(id: string, name: string) {
    const formData = new FormData()
    formData.set("name", name)
    const { error } = await updateProject(id, {}, formData)
    if (error) return error

    setProjects((current) =>
      current.map((project) =>
        project.id === id ? { ...project, name: name.trim() } : project
      )
    )
  }

  async function remove(id: string) {
    const { error } = await deleteProject(id)
    if (error) return error

    setProjects((current) => current.filter((project) => project.id !== id))
  }

  return { projects, rename, remove }
}
