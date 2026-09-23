"use client"

import { useEffect, useState } from "react"

/**
 * Llama a una server action al montar (y cuando cambia `key`).
 * `data` es `null` mientras carga; `failed` avisa si falló.
 */
export function useActionData<T>(action: () => Promise<T>, key = "") {
  const [data, setData] = useState<T | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false

    action()
      .then((result) => {
        if (cancelled) return
        setData(result)
        setFailed(false)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })

    return () => {
      cancelled = true
    }
  }, [action, key])

  return { data, failed, setData }
}
