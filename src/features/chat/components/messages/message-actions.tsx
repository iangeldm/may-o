"use client"

import { type ComponentProps, type ReactNode, useState } from "react"
import { CheckIcon, CopyIcon } from "lucide-react"
import { formatShortDate } from "@/libs/format"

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
