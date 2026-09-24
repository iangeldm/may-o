"use client"

import { useState } from "react"
import { reviewPlugin } from "../actions/review-plugin"
import { categoryLabel } from "../libs/catalog"
import type { PluginDetail } from "../types"
import { PluginContents } from "./plugin-contents"
import { PluginIcon } from "./plugin-icon"

/**
 * Un plugin en la cola de revisión: quién lo envía, todo lo que trae y
 * Aprobar / Rechazar (rechazar pide una nota que el autor verá).
 */
export function ReviewCard({
  plugin,
  onDone
}: {
  plugin: PluginDetail
  /** Tras aprobar o rechazar (lo quita de la cola). */
  onDone: () => void
}) {
  const [note, setNote] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  async function decide(decision: "published" | "rejected") {
    setBusy(true)
    const result = await reviewPlugin(
      plugin.id,
      plugin.updatedAt,
      decision,
      note
    )
    setBusy(false)
    if (result.error) return setError(result.error)
    onDone()
  }

  return (
    <li className="flex flex-col gap-5 rounded-[28px] bg-sidebar p-4 md:p-5">
      <header className="flex items-start gap-4">
        <PluginIcon name={plugin.icon} />
        <div className="min-w-0 flex-1">
          <p className="font-heading text-lg font-semibold tracking-tight">
            {plugin.name}{" "}
            <span className="font-sans text-sm font-normal text-muted-foreground">
              v{plugin.version}
            </span>
          </p>
          <p className="text-xs text-muted-foreground">
            {plugin.authorName || "Anónimo"} · {categoryLabel(plugin.category)}{" "}
            · {plugin.slug}
          </p>
          <p className="mt-2 text-sm leading-relaxed">{plugin.description}</p>
        </div>
      </header>

      <PluginContents manifest={plugin.manifest} />

      <div className="flex flex-col gap-3">
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Nota para el autor (obligatoria si lo rechazas)"
          aria-label="Nota de revisión"
          rows={2}
          className="w-full resize-y rounded-lg bg-background px-3 py-2.5 text-sm outline-none placeholder:text-muted-foreground"
        />
        {error && <p className="text-sm text-destructive">{error}</p>}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => decide("rejected")}
            className="h-9 rounded-lg px-4 text-sm font-medium text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-60"
          >
            Rechazar
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => decide("published")}
            className="h-9 rounded-lg bg-foreground px-4 text-sm font-medium text-background transition-opacity hover:opacity-85 disabled:opacity-60"
          >
            Aprobar y publicar
          </button>
        </div>
      </div>
    </li>
  )
}
