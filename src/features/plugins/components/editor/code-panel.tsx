"use client"

import { FileCode2Icon } from "lucide-react"
import { SITE } from "@/config/site"

/**
 * La pestaña "Código": el manifiesto en YAML, editable. Lo que se escribe
 * aquí cambia también el formulario (si el YAML se puede leer).
 */
export function CodePanel({
  code,
  error,
  onChange
}: {
  code: string
  error: string
  onChange: (code: string) => void
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 px-1">
        <span className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <FileCode2Icon className="size-3.5" />
          extension.yaml
        </span>
        <a
          href={`${SITE.site.repository}/blob/master/docs/plugins.md`}
          target="_blank"
          rel="noreferrer"
          className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          Guía del formato
        </a>
      </div>
      <textarea
        value={code}
        onChange={(event) => onChange(event.target.value)}
        spellCheck={false}
        autoCapitalize="off"
        aria-label="Código de la extensión (YAML)"
        maxLength={SITE.limits.plugins.manifestChars}
        className="min-h-[36rem] w-full resize-y rounded-2xl bg-background p-5 font-mono text-[13px] leading-relaxed shadow-xs outline-none"
      />
      {error && (
        <p
          role="alert"
          className="px-1 text-xs text-destructive"
        >
          {error} Corrígelo para volver al formulario.
        </p>
      )}
    </div>
  )
}
