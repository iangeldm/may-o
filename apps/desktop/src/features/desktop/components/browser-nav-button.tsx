"use client"

import { useEffect, useState, useSyncExternalStore } from "react"
import { GlobeIcon } from "lucide-react"
import { getDesktop, openMayoBrowser } from "../libs/desktop"

/**
 * Fila del sidebar (Chat y Work): abre el navegador de Mayo para iniciar
 * sesión a mano. Solo en el escritorio.
 */
export function BrowserNavButton({ className }: { className: string }) {
  // En el servidor no se sabe si corre en Electron: primero nada.
  const desktop = useSyncExternalStore(
    noop,
    () => getDesktop() !== null,
    () => false
  )
  const [error, setError] = useState("")

  useEffect(() => {
    if (!error) return
    const timer = setTimeout(() => setError(""), 5000)
    return () => clearTimeout(timer)
  }, [error])

  if (!desktop) return null

  return (
    <>
      <button
        type="button"
        onClick={async () => {
          const result = await openMayoBrowser()
          setError(result.ok ? "" : result.error)
        }}
        title="Inicia sesión en las páginas que quieras que Mayo use"
        className={className}
      >
        <GlobeIcon className="size-4 shrink-0" />
        Navegador de Mayo
      </button>
      {error && (
        <p
          role="alert"
          className="px-2.5 pb-1 text-xs font-medium text-destructive"
        >
          {error}
        </p>
      )}
    </>
  )
}

function noop() {
  return () => {}
}
