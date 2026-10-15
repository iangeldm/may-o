"use client"

import { useEffect, useState } from "react"
import { getWorkGitStatus } from "../actions/get-work-git-status"
import type { WorkGitStatus, WorkPlace } from "../types"

// Mientras el agente trabaja, los +/− se ven crecer; quieto, basta cada tanto y al volver a la ventana.
const BUSY_POLL_MS = 4000
const IDLE_POLL_MS = 30_000

/**
 * La rama y los cambios de la carpeta donde trabaja la conversación (la del
 * proyecto o su worktree), al día.
 */
export function useGitStatus(place: WorkPlace, folder: string, busy: boolean) {
  const { projectId, threadId } = place
  // Con la carpeta: al cambiarla no se ve la rama de la anterior.
  const key = `${projectId}|${threadId}|${folder}`
  const [state, setState] = useState<{
    key: string
    status: WorkGitStatus | null
  } | null>(null)

  useEffect(() => {
    let alive = true
    const load = () =>
      void getWorkGitStatus({ projectId, threadId })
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
  }, [projectId, threadId, key, busy])

  return state && state.key === key ? state.status : null
}
