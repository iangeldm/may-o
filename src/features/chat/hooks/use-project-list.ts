"use client"

import { useState } from "react"
import { deleteProject } from "@/features/projects/actions/delete-project"
import { updateProject } from "@/features/projects/actions/update-project"
import type { ChatProject } from "../types"

/** Toma la lista nueva del servidor sin `useEffect`. */
export function useProjectList(initialProjects: ChatProject[]) {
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
