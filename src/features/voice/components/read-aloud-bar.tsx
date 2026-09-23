"use client"

import { Orb } from "@/features/may-o"
import type { ReadAloud } from "../types"

/** Barra "Hablando… Detener" mientras se lee una respuesta (o el error). */
export function ReadAloudBar({ readAloud }: { readAloud: ReadAloud }) {
  if (readAloud.error) {
    return (
      <p
        role="alert"
        className="mb-2 text-center text-sm text-destructive"
      >
        {readAloud.error}
      </p>
    )
  }

  if (!readAloud.speakingId) return null

  return (
    <div className="mx-auto mb-2 flex w-fit items-center gap-2 rounded-full bg-sidebar py-1 pr-1 pl-2 text-sm">
      <div aria-hidden>
        <Orb
          state="speaking"
          className="size-6"
        />
      </div>
      <span className="text-muted-foreground">Hablando…</span>
      <button
        type="button"
        onClick={readAloud.stop}
        className="rounded-full bg-background px-3 py-1 text-xs font-medium transition-colors hover:bg-muted"
      >
        Detener
      </button>
    </div>
  )
}
