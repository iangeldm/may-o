"use client"

import { useState } from "react"
import { deleteProject } from "../actions/delete-project"
import { updateProject } from "../actions/update-project"
import type { ProjectRef } from "../types"

/**
 * Los proyectos del sidebar. Toma la lista nueva del servidor sin
 * `useEffect`; `rename` y `remove` devuelven el error, si hubo.
 */
export function useProjectList(initialProjects: ProjectRef[]) {
  const [projects, setProjects] = useState(initialProjects)
  const [lastInitial, setLastInitial] = useState(initialProjects)
  if (initialProjects !== lastInitial) {
    setLastInitial(initialProjects)
    setProjects(initialProjects)
  }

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
