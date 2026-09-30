"use client"

import { type ComponentProps, type ReactNode, useState } from "react"
import { CheckIcon, CopyIcon, TimerIcon, ZapIcon } from "lucide-react"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@/components/ui/tooltip"
import { formatMs, formatSpeed } from "@/libs/ai/speed"
import { formatCost, formatShortDate, formatTokens } from "@/libs/format"
import type { ChatMessage } from "../../types"

/**
 * La fila bajo un mensaje: sus botones y, al lado, la fecha corta ("17 sept").
 * Aparece al pasar el mouse por el mensaje (o al llegar con el teclado); en
 * el celular y con `pinned` se ve siempre.
 */
export function MessageActions({
  createdAt,
  pinned = false,
  align = "start",
  children
}: {
  createdAt?: string
  pinned?: boolean
  align?: "start" | "end"
  children: ReactNode
}) {
  return (
    <div
      className={`flex items-center gap-0.5 transition-opacity duration-150 ${
        align === "end" ? "-mr-2 flex-row-reverse" : "-ml-2"
      } ${
        pinned
          ? ""
          : "md:opacity-0 md:group-hover/message:opacity-100 md:focus-within:opacity-100"
      }`}
    >
      {children}
      {createdAt && (
        // El servidor y el navegador pueden estar en zonas horarias distintas.
        <time
          suppressHydrationWarning
          dateTime={createdAt}
          title={new Date(createdAt).toLocaleString("es-CO")}
          className="px-1.5 text-xs text-muted-foreground tabular-nums"
        >
          {formatShortDate(createdAt)}
        </time>
      )}
    </div>
  )
}

/** Un botón de la fila: ícono con su nombre para lectores de pantalla. */
export function ActionButton({
  label,
  className = "",
  ...props
}: ComponentProps<"button"> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground ${className}`}
      {...props}
    />
  )
}

export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)

  function copy() {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <ActionButton
      label={copied ? "Copiado" : "Copiar"}
      onClick={copy}
    >
      {copied ? (
        <CheckIcon className="size-4" />
      ) : (
        <CopyIcon className="size-4" />
      )}
    </ActionButton>
  )
}

/**
 * Las cifras de una respuesta junto a sus botones: velocidad y tiempo total.
 * Al pasar el mouse, el detalle en una lista. Las respuestas viejas, sin
 * medición, no muestran nada.
 */
export function AnswerStats({
  metadata
}: {
  metadata: ChatMessage["metadata"]
}) {
  if (metadata?.durationMs === undefined) return null
  const { tokensPerSecond, durationMs, firstTokenMs, usage, cost } = metadata
  const writingMs = firstTokenMs == null ? null : durationMs - firstTokenMs

  const rows: [string, string][] = [
    ["Empezó a escribir", formatMs(firstTokenMs ?? null)],
    ["Escribiendo", formatMs(writingMs)],
    ["Tiempo total", formatMs(durationMs)],
    ["Velocidad", formatSpeed(tokensPerSecond ?? null)],
    ["Tokens escritos", formatTokens(usage?.outputTokens ?? 0)],
    // `null`: el proveedor no dice cuánto costó.
    ["Costo", cost === null ? "Sin dato" : formatCost(cost ?? 0)]
  ]

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={`Cifras: ${rows.map((row) => row.join(" ")).join(", ")}`}
          className="flex h-8 items-center gap-2.5 rounded-lg px-1.5 text-xs text-muted-foreground tabular-nums transition-colors hover:text-foreground"
        >
          {tokensPerSecond != null && (
            <span className="flex items-center gap-1">
              <ZapIcon className="size-3.5" />
              {Math.round(tokensPerSecond)} tok/s
            </span>
          )}
          <span className="flex items-center gap-1">
            <TimerIcon className="size-3.5" />
            {formatMs(durationMs)}
          </span>
        </button>
      </TooltipTrigger>
      {/* En el gris wash de la paleta (no en tinta), flotando con sombra. */}
      <TooltipContent
        side="top"
        sideOffset={4}
        className="block min-w-52 rounded-xl bg-muted p-2 text-foreground shadow-lg [&_svg]:bg-muted! [&_svg]:fill-muted!"
      >
        <dl className="flex flex-col">
          {rows.map(([label, value]) => (
            <div
              key={label}
              className="flex items-baseline justify-between gap-6 px-1.5 py-1"
            >
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-medium tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </TooltipContent>
    </Tooltip>
  )
}
