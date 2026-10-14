"use client"

import type { ReactNode } from "react"
import { LoaderCircleIcon } from "lucide-react"
import { useFormStatus } from "react-dom"

/** Botón de envío: se desactiva y gira mientras la action trabaja. */
export function SubmitButton({
  children,
  variant = "primary",
  className = ""
}: {
  children: ReactNode
  variant?: "primary" | "ghost"
  className?: string
}) {
  const { pending } = useFormStatus()

  const styles =
    variant === "primary"
      ? "bg-foreground text-background hover:opacity-85"
      : "text-muted-foreground hover:bg-muted hover:text-foreground"

  return (
    <button
      type="submit"
      disabled={pending}
      className={`flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition disabled:cursor-wait disabled:opacity-60 ${styles} ${className}`}
    >
      {pending && <LoaderCircleIcon className="size-4 animate-spin" />}
      {children}
    </button>
  )
}
