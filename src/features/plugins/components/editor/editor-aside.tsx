"use client"

import {
  CircleAlertIcon,
  CircleCheckIcon,
  LoaderCircleIcon
} from "lucide-react"
import { FormMessage } from "@/components/form/form-message"
import { type ActionResult } from "@/types/action-result"
import type { Manifest } from "../../libs/manifest"
import { previewSummary } from "../../libs/to-plugin"
import { PluginCard } from "../plugin-card"

interface EditorAsideProps {
  validation: { manifest: Manifest } | { errors: string[] }
  result: ActionResult
  saving: boolean
  onSave: () => void
  /** Estaba publicado: guardar lo vuelve privado. */
  wasPublished: boolean
}

/**
 * La columna del editor: si está listo o qué falta, cómo se verá la tarjeta
 * y el botón para guardar.
 */
export function EditorAside({
  validation,
  result,
  saving,
  onSave,
  wasPublished
}: EditorAsideProps) {
  const ready = "manifest" in validation

  return (
    <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-20 lg:self-start">
      {ready ? (
        <>
          <p className="flex items-center gap-2 rounded-2xl bg-success/10 px-4 py-3 text-sm font-medium text-success">
            <CircleCheckIcon className="size-4" />
            Listo para guardar
          </p>
          <PluginCard
            plugin={previewSummary(validation.manifest)}
            preview
          />
        </>
      ) : (
        <div className="rounded-2xl bg-destructive/10 p-4 text-sm text-destructive">
          <p className="flex items-center gap-2 font-medium">
            <CircleAlertIcon className="size-4" />
            {validation.errors.length === 1
              ? "1 cosa por completar"
              : `${validation.errors.length} cosas por completar`}
          </p>
          <ul className="mt-2 flex flex-col gap-1 font-mono text-xs leading-relaxed">
            {validation.errors.slice(0, 10).map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </div>
      )}

      <FormMessage result={result} />

      <button
        type="button"
        onClick={onSave}
        disabled={!ready || saving}
        className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-foreground text-sm font-medium text-background transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {saving && <LoaderCircleIcon className="size-4 animate-spin" />}
        Guardar
      </button>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {wasPublished
          ? "Al guardar, vuelve a ser privada hasta que la publiques de nuevo. Quien ya la instaló conserva su versión."
          : "Queda privada y funciona al instante en tu cuenta. Publicarla para los demás es opcional."}
      </p>
    </aside>
  )
}
