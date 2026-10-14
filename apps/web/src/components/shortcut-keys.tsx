"use client"

import { useSyncExternalStore } from "react"
import { type Shortcut, shortcutKeys } from "@/libs/shortcuts"

/** Las teclas de un atajo ("Ctrl K", o "⌘ K" en Mac). */
export function ShortcutKeys({
  shortcut,
  className = ""
}: {
  shortcut: Shortcut
  className?: string
}) {
  // En el servidor no se sabe el sistema: primero "Ctrl", luego el real.
  const mac = useSyncExternalStore(
    noop,
    () => /Mac|iPhone|iPad/.test(navigator.userAgent),
    () => false
  )

  return (
    <span className={`flex items-center gap-1 ${className}`}>
      {shortcutKeys(shortcut, mac).map((key) => (
        <kbd
          key={key}
          className="grid h-5 min-w-5 place-items-center rounded-md bg-muted px-1 font-sans text-[11px] font-medium text-muted-foreground"
        >
          {key}
        </kbd>
      ))}
    </span>
  )
}

function noop() {
  return () => {}
}
