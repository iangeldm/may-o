"use client"

import { useCallback, useEffect, useState } from "react"
import { getRemoteStatus } from "../libs/remote-api"
import {
  readRemote,
  removeRemote,
  saveRemote,
  tokenHint
} from "../libs/remote-instance"
import type { RemoteStatus } from "../types"

/** Lo que se muestra de la instancia guardada (nunca el token entero). */
export interface RemoteSummary {
  url: string
  name: string
  tokenHint: string
}

function summary(): RemoteSummary | null {
  const saved = readRemote()
  return (
    saved && {
      url: saved.url,
      name: saved.name,
      tokenHint: tokenHint(saved.token)
    }
  )
}

/**
 * La instancia guardada en este navegador y cómo está la conexión. `saved` es
 * `undefined` mientras se lee (el servidor no sabe qué hay en el navegador).
 */
export function useRemoteInstance() {
  const [saved, setSaved] = useState<RemoteSummary | null | undefined>()
  const [status, setStatus] = useState<RemoteStatus | null>(null)
  const [testing, setTesting] = useState(false)

  const test = useCallback(async () => {
    setTesting(true)
    setStatus(await getRemoteStatus())
    setTesting(false)
  }, [])

  useEffect(() => {
    const current = summary()
    // Se lee del navegador una vez, al montar: el servidor no lo conoce.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSaved(current)
    if (current) void test()
  }, [test])

  async function save(input: {
    url: string
    token: string
    name: string
  }): Promise<{ error?: string }> {
    const result = saveRemote(input)
    if (result.error) return result
    setSaved(summary())
    await test()
    return {}
  }

  function remove() {
    removeRemote()
    setSaved(null)
    setStatus(null)
  }

  return { saved, status, testing, test, save, remove }
}

export type RemoteInstanceState = ReturnType<typeof useRemoteInstance>
