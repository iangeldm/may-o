"use client"

import type { ReactNode } from "react"
import { ChevronDownIcon } from "lucide-react"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger
} from "@/components/ui/collapsible"
import { cn } from "@/libs/utils"

/*
 * El hilo de trabajo de una respuesta: una línea que resume (o cuenta en vivo)
 * lo que hizo la IA, y debajo los pasos sobre un riel fino. Rehecho sobre el
 * Chain of Thought de AI Elements con el diseño de May-O: sin cajas ni bordes.
 */

/** Plegable; `open` y `onOpenChange` son opcionales. */
export const ChainOfThought = Collapsible

/** La marca de May-O: un punto de su orbe que respira mientras trabaja. */
export function ThinkingMark({ active }: { active: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "thinking-mark size-2.5 shrink-0 rounded-full",
        active && "motion-safe:animate-thinking"
      )}
    />
  )
}

/**
 * La línea que abre y cierra el hilo: marca, texto y flecha. `note` va tras el
 * texto y nunca se corta (p. ej. "1 falló").
 */
export function ChainOfThoughtHeader({
  active,
  note,
  children
}: {
  active: boolean
  note?: ReactNode
  children: ReactNode
}) {
  return (
    <CollapsibleTrigger className="group flex max-w-full items-center gap-2.5 rounded-lg py-1 text-left text-sm text-muted-foreground transition-colors hover:text-foreground">
      <ThinkingMark active={active} />
      <span
        className={cn(
          "min-w-0 truncate",
          active && "text-foreground motion-safe:animate-pulse"
        )}
      >
        {children}
      </span>
      {note && <span className="shrink-0">{note}</span>}
      <ChevronDownIcon className="size-3.5 shrink-0 opacity-60 transition-transform duration-200 group-data-[state=open]:rotate-180" />
    </CollapsibleTrigger>
  )
}

/** Los pasos del hilo, uno debajo de otro sobre el riel. */
export function ChainOfThoughtContent({ children }: { children: ReactNode }) {
  return (
    <CollapsibleContent className="outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-top-1">
      <ol className="mt-2 ml-px">{children}</ol>
    </CollapsibleContent>
  )
}

/**
 * Un paso: su ícono (o un punto) sobre el riel y lo que pasó. `failed` lo pinta
 * con el color de error; `active`, en tinta.
 */
export function ChainOfThoughtStep({
  icon,
  status = "complete",
  children
}: {
  icon?: ReactNode
  status?: "active" | "complete" | "failed"
  children: ReactNode
}) {
  return (
    <li className="group/step relative flex gap-3 pb-4 last:pb-1">
      <span
        className={cn(
          "relative z-10 mt-px grid size-5 shrink-0 place-items-center [&_svg]:size-3.5",
          status === "failed" ? "text-destructive" : "text-muted-foreground",
          status === "active" && "text-foreground"
        )}
      >
        {icon ?? <span className="size-1.5 rounded-full bg-current" />}
      </span>
      {/* El riel: une este paso con el siguiente. */}
      <span
        aria-hidden
        className="absolute top-6 bottom-0 left-2.5 w-px -translate-x-1/2 bg-border group-last/step:hidden"
      />
      <div className="min-w-0 flex-1 text-sm">{children}</div>
    </li>
  )
}
