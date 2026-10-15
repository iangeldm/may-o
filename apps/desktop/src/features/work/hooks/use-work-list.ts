"use client"

import { createContext, use } from "react"
import { getDesktop } from "@/features/desktop"
import { useSyncedState } from "@/hooks/use-synced-state"
import { changeWorkProjectFolder } from "../actions/change-work-project-folder"
import { createWorkProject } from "../actions/create-work-project"
import { deleteWorkProject } from "../actions/delete-work-project"
import { deleteWorkThread } from "../actions/delete-work-thread"
import { pinWorkThread } from "../actions/pin-work-thread"
import { renameWorkProject } from "../actions/rename-work-project"
import { renameWorkThread } from "../actions/rename-work-thread"
import {
  VOICE_THREAD_ID,
  type WorkIndex,
  type WorkProject,
  type WorkThread,
  type WorkWorktree
} from "../types"

/**
 * Los proyectos y conversaciones de Work en pantalla: cambian al instante y se
 * guardan en el equipo (las acciones devuelven el error, si hubo).
 */
export function useWorkList(initial: WorkIndex) {
  const [projects, setProjects] = useSyncedState(initial.projects)
  const [threads, setThreads] = useSyncedState(initial.threads)

  /** Elige una carpeta con el diálogo de Windows y la vuelve proyecto. */
  async function addProject(): Promise<
    { project?: WorkProject; error?: string } | undefined
  > {
    const folder = await getDesktop()?.pickFolder()
    if (!folder) return undefined
    const result = await createWorkProject({ folder })
    if (result.project) setProjects([result.project, ...projects])
    return result
  }

  async function renameProject(id: string, name: string) {
    const { error } = await renameWorkProject(id, name)
    if (error) return error
    setProjects((current) =>
      current.map((item) =>
        item.id === id ? { ...item, name: name.trim() } : item
      )
    )
  }

  /** Elige otra carpeta para el proyecto (el diálogo abre en la actual). */
  async function changeProjectFolder(id: string) {
    const current = projects.find((item) => item.id === id)
    const folder = await getDesktop()?.pickFolder(current?.folder)
    if (!folder || folder === current?.folder) return undefined
    const { project, error } = await changeWorkProjectFolder(id, folder)
    if (error) return error
    if (project) {
      setProjects((list) =>
        list.map((item) => (item.id === id ? project : item))
      )
    }
  }

  async function removeProject(id: string) {
    const { error } = await deleteWorkProject(id)
    if (error) return error
    setProjects((current) => current.filter((item) => item.id !== id))
    setThreads((current) => current.filter((item) => item.projectId !== id))
  }

  /** Terminó una respuesta: la conversación sube (o aparece, si es nueva). */
  function moveToTop(
    id: string,
    title: string,
    projectId: string | null,
    worktree: WorkWorktree | null = null
  ) {
    setThreads((current) => {
      const existing = current.find((item) => item.id === id)
      const now = new Date().toISOString()
      const thread: WorkThread = existing
        ? {
            ...existing,
            updatedAt: now,
            worktree: worktree ?? existing.worktree
          }
        : {
            id,
            projectId: id === VOICE_THREAD_ID ? null : projectId,
            title,
            permissionMode: "manual",
            pinned: false,
            profile: null,
            worktree,
            createdAt: now,
            updatedAt: now
          }
      return [thread, ...current.filter((item) => item.id !== id)]
    })
  }

  /** El nombre mientras la IA lo escribe (el servidor lo guarda). */
  function showTitle(id: string, title: string) {
    setThreads((current) =>
      current.map((item) => (item.id === id ? { ...item, title } : item))
    )
  }

  /** Se quitó un worktree: sus conversaciones vuelven a la carpeta del proyecto. */
  function forgetWorktree(folder: string) {
    setThreads((current) =>
      current.map((item) =>
        item.worktree?.folder === folder ? { ...item, worktree: null } : item
      )
    )
  }

  async function renameThread(id: string, title: string) {
    const { error } = await renameWorkThread(id, title)
    if (error) return error
    showTitle(id, title.trim())
  }

  async function removeThread(id: string) {
    const { error } = await deleteWorkThread(id)
    if (error) return error
    setThreads((current) => current.filter((item) => item.id !== id))
  }

  async function pinThread(id: string, pinned: boolean) {
    const before = threads
    setThreads((current) =>
      current.map((item) => (item.id === id ? { ...item, pinned } : item))
    )
    const { error } = await pinWorkThread(id, pinned)
    if (error) {
      setThreads(before)
      return error
    }
  }

  return {
    projects,
    threads,
    addProject,
    renameProject,
    changeProjectFolder,
    removeProject,
    moveToTop,
    showTitle,
    forgetWorktree,
    renameThread,
    removeThread,
    pinThread
  }
}

export type WorkList = ReturnType<typeof useWorkList>

export const WorkListContext = createContext<WorkList | null>(null)

/** La lista de Work desde cualquier componente dentro de `WorkSpace`. */
export function useWorkListContext(): WorkList {
  const list = use(WorkListContext)
  if (!list) throw new Error("useWorkListContext va dentro de WorkSpace.")
  return list
}
