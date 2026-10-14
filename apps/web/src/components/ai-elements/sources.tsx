"use client"

import type { ComponentProps } from "react"
import { ArrowUpRightIcon, ChevronDownIcon } from "lucide-react"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger
} from "@/components/ui/collapsible"
import { cn } from "@/libs/utils"

/*
 * Las fuentes de una respuesta: una línea discreta ("3 fuentes") que abre una
 * fila de chips con el dominio de cada página. Rehecho sobre Sources de AI
 * Elements con el diseño de May-O.
 */

export const Sources = ({
  className,
  ...props
}: ComponentProps<typeof Collapsible>) => (
  <Collapsible
    className={cn("text-sm", className)}
    {...props}
  />
)

export const SourcesTrigger = ({ count }: { count: number }) => (
  <CollapsibleTrigger className="group flex items-center gap-1.5 rounded-lg py-1 text-muted-foreground transition-colors hover:text-foreground">
    {count === 1 ? "1 fuente" : `${count} fuentes`}
    <ChevronDownIcon className="size-3.5 opacity-60 transition-transform duration-200 group-data-[state=open]:rotate-180" />
  </CollapsibleTrigger>
)

export const SourcesContent = ({
  className,
  ...props
}: ComponentProps<typeof CollapsibleContent>) => (
  <CollapsibleContent
    className={cn(
      "mt-1.5 flex flex-wrap gap-1.5 outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0",
      className
    )}
    {...props}
  />
)

/** Una fuente: su dominio en un chip; abre la página en otra pestaña. */
export const Source = ({ href, title }: { href: string; title: string }) => (
  <a
    href={href}
    title={href}
    target="_blank"
    rel="noreferrer"
    className="group/source inline-flex max-w-64 items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
  >
    <span className="truncate">{title}</span>
    <ArrowUpRightIcon className="size-3 shrink-0 opacity-50 transition-opacity group-hover/source:opacity-100" />
  </a>
)
