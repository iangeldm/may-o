"use client"

import { ChevronRightIcon } from "lucide-react"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger
} from "@/components/ui/collapsible"
import {
  DEFAULT_INSTRUCTIONS,
  INSTRUCTIONS_MAX_LENGTH
} from "../libs/instructions"

interface AdvancedInstructionsProps {
  value: string
  onChange: (value: string) => void
  disabled: boolean
}

/**
 * Las instrucciones que reciben todos los modelos antes del reto, plegadas.
 * Se pueden editar y volver a las de siempre.
 */
export function AdvancedInstructions({
  value,
  onChange,
  disabled
}: AdvancedInstructionsProps) {
  const edited = value !== DEFAULT_INSTRUCTIONS

  return (
    <Collapsible className="group">
      <CollapsibleTrigger className="flex w-full items-center gap-1.5 rounded-lg py-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
        <ChevronRightIcon className="size-4 transition-transform group-data-[state=open]:rotate-90" />
        Instrucciones avanzadas
        {edited && (
          <span className="ml-auto text-xs text-foreground">Editadas</span>
        )}
      </CollapsibleTrigger>
      <CollapsibleContent className="flex flex-col gap-2 pt-2">
        <textarea
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          maxLength={INSTRUCTIONS_MAX_LENGTH}
          rows={6}
          aria-label="Instrucciones avanzadas"
          className="w-full resize-y rounded-xl bg-sidebar p-3 text-sm leading-relaxed outline-none placeholder:text-muted-foreground focus:bg-muted disabled:opacity-60"
        />
        <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
          <p>Con Página web se suman las reglas del documento HTML.</p>
          {edited && (
            <button
              type="button"
              onClick={() => onChange(DEFAULT_INSTRUCTIONS)}
              disabled={disabled}
              className="shrink-0 font-medium text-foreground underline underline-offset-4 disabled:opacity-60"
            >
              Restablecer
            </button>
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}
