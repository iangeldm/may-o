import type { ComponentProps } from "react"

const TONES = {
  primary: "bg-foreground text-background hover:opacity-85",
  danger: "bg-destructive text-white hover:opacity-85 dark:text-black",
  plain: "text-muted-foreground hover:bg-muted hover:text-foreground"
}

/** Botón de los cuadros de diálogo: principal, peligro o sin fondo. */
export function DialogButton({
  tone = "plain",
  type = "button",
  className = "",
  ...props
}: ComponentProps<"button"> & { tone?: keyof typeof TONES }) {
  return (
    <button
      type={type}
      className={`h-9 rounded-lg px-4 text-sm font-medium transition disabled:opacity-60 ${TONES[tone]} ${className}`}
      {...props}
    />
  )
}
