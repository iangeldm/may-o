"use client"

import { useEffect, useState } from "react"
import { getWorkGitStatus } from "../actions/get-work-git-status"
import type { WorkGitStatus, WorkProject } from "../types"

// Mientras el agente trabaja, los +/− se ven crecer; quieto, basta cada tanto y al volver a la ventana.
const BUSY_POLL_MS = 4000
const IDLE_POLL_MS = 30_000

/** La rama y los cambios de la carpeta del proyecto, al día. */
export function useGitStatus(project: WorkProject | null, busy: boolean) {
  const projectId = project?.id ?? null
  // Proyecto + carpeta: al cambiar de carpeta no se ve la rama de la anterior.
  const key = project ? `${project.id}|${project.folder}` : null
  const [state, setState] = useState<{
    key: string
    status: WorkGitStatus | null
  } | null>(null)

  useEffect(() => {
    if (!projectId || !key) return
    let alive = true
    const load = () =>
      void getWorkGitStatus(projectId)
        .then((status) => alive && setState({ key, status }))
        .catch(() => {})
    load()
    const timer = setInterval(load, busy ? BUSY_POLL_MS : IDLE_POLL_MS)
    window.addEventListener("focus", load)
    return () => {
      alive = false
      clearInterval(timer)
      window.removeEventListener("focus", load)
    }
  }, [projectId, key, busy])

  return state && state.key === key ? state.status : null
}
