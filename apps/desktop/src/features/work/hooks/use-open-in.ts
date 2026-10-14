"use client"

import { useEffect, useState } from "react"
import { type OpenInApp, getDesktop } from "@/features/desktop"

const PREFERRED_KEY = "mayo.work.openIn"

// Las apps se buscan una vez por ventana (Electron también las guarda).
let cached: Promise<OpenInApp[]> | null = null

/**
 * «Abrir en…»: las apps de este equipo que abren una carpeta y la preferida
 * (la última usada, o el primer editor).
 */
export function useOpenIn() {
  const [apps, setApps] = useState<OpenInApp[]>([])
  const [preferredId, setPreferredId] = useState<string | null>(readPreferred)
  const [error, setError] = useState("")

  useEffect(() => {
    const desktop = getDesktop()
    if (!desktop?.openInApps) return
    let alive = true
    cached ??= desktop.openInApps().catch(() => [])
    void cached.then((list) => alive && setApps(list))
    return () => {
      alive = false
    }
  }, [])

  const preferred =
    apps.find((app) => app.id === preferredId) ??
    apps.find((app) => app.kind === "editor") ??
    apps[0] ??
    null

  async function open(app: OpenInApp, folder: string) {
    setError("")
    setPreferredId(app.id)
    try {
      localStorage.setItem(PREFERRED_KEY, app.id)
    } catch {}
    const result = await getDesktop()?.openIn(app.id, folder)
    if (result && !result.ok) setError(result.error)
  }

  return { apps, preferred, open, error }
}

function readPreferred(): string | null {
  try {
    return localStorage.getItem(PREFERRED_KEY)
  } catch {
    return null
  }
}
