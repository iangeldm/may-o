"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { getWorkReview } from "../actions/get-work-review"
import { revertWorkFile } from "../actions/revert-work-file"
import { revertWorkHunk } from "../actions/revert-work-hunk"
import type { ReviewList, WorkPlace } from "../types"

/**
 * Los cambios sin commit del proyecto para el panel de revisión. Se piden al
 * abrir, al volver a la ventana y cuando el agente termina un turno; revertir
 * vuelve a pedirlos. `version` sube con cada lectura: los diffs abiertos se
 * recargan con ella.
 */
export function useReview(place: WorkPlace, busy: boolean) {
  const { projectId, threadId } = place
  const [list, setList] = useState<ReviewList | null | undefined>(undefined)
  const [version, setVersion] = useState(0)
  const [error, setError] = useState("")
  const wasBusy = useRef(busy)

  const refresh = useCallback(async () => {
    const next = await getWorkReview({ projectId, threadId }).catch(() => null)
    setList(next)
    setVersion((value) => value + 1)
  }, [projectId, threadId])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- primera lectura al abrir
    void refresh()
    const onFocus = () => void refresh()
    window.addEventListener("focus", onFocus)
    return () => window.removeEventListener("focus", onFocus)
  }, [refresh])

  // El agente terminó: lo que cambió aparece.
  useEffect(() => {
    if (wasBusy.current && !busy) void refresh()
    wasBusy.current = busy
  }, [busy, refresh])

  const revertHunk = useCallback(
    async (file: string, hunkId: string) => {
      setError("")
      const result = await revertWorkHunk({ projectId, threadId }, file, hunkId)
      if (result.error) setError(result.error)
      await refresh()
    },
    [projectId, threadId, refresh]
  )

  /** Para el cuadro de confirmación: devuelve el error, si hubo. */
  const revertFile = useCallback(
    async (file: string) => {
      const result = await revertWorkFile({ projectId, threadId }, file)
      await refresh()
      return result.error
    },
    [projectId, threadId, refresh]
  )

  return { list, version, error, refresh, revertHunk, revertFile }
}
