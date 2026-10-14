"use client"

import { useCallback, useEffect, useState } from "react"
import { getDesktop } from "@/features/desktop"
import { getRemoteStatus } from "../actions/get-remote-status"
import type {
  RemoteInstanceInput,
  RemoteInstanceSummary,
  RemoteStatus
} from "../types"

/**
 * La instancia remota guardada en este equipo (sin el token) y cómo está la
 * conexión. Guardar o quitar pasa por Electron (cifra el token); probar, por
 * el servidor local.
 */
export function useRemoteInstance() {
  const desktop = getDesktop()
  const [saved, setSaved] = useState<RemoteInstanceSummary | null>()
  const [status, setStatus] = useState<RemoteStatus | null>(null)
  const [testing, setTesting] = useState(false)

  const test = useCallback(async () => {
    setTesting(true)
    setStatus(await getRemoteStatus())
    setTesting(false)
  }, [])

  useEffect(() => {
    let active = true
    void getDesktop()
      ?.getRemoteInstance()
      .then((summary) => {
        if (!active) return
        setSaved(summary)
        if (summary) void test()
      })
    return () => {
      active = false
    }
  }, [test])

  async function save(input: RemoteInstanceInput): Promise<{ error?: string }> {
    const result = await desktop?.saveRemoteInstance(input)
    if (!result) return { error: "Solo en May-O Desktop." }
    if (!result.ok) return { error: result.error }
    setSaved(await desktop?.getRemoteInstance())
    await test()
    return {}
  }

  async function remove() {
    await desktop?.removeRemoteInstance()
    setSaved(null)
    setStatus(null)
  }

  return {
    available: Boolean(desktop),
    /** `undefined` mientras se lee. */
    saved,
    status,
    testing,
    test,
    save,
    remove
  }
}

export type RemoteInstanceState = ReturnType<typeof useRemoteInstance>
