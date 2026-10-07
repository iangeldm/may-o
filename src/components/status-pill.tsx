import type { ReactNode } from "react"

/** verde = listo, ámbar = falta algo, rojo = falló, azul = información. */
export type StatusTone = "success" | "warning" | "danger" | "info" | "neutral"

const TONES: Record<StatusTone, { pill: string; dot: string }> = {
  success: { pill: "bg-success/12 text-success", dot: "bg-success" },
  warning: { pill: "bg-warning/12 text-warning", dot: "bg-warning" },
  danger: { pill: "bg-destructive/10 text-destructive", dot: "bg-destructive" },
  info: { pill: "bg-info/12 text-info", dot: "bg-info" },
  neutral: {
    pill: "bg-muted text-muted-foreground",
    dot: "bg-muted-foreground"
  }
}

/**
 * Insignia de estado ("Conectado", "Instalada"…) con un punto de color o un
 * ícono.
 */
export function StatusPill({
  tone,
  icon,
  children
}: {
  tone: StatusTone
  /** En lugar del punto (de tamaño `size-3`). */
  icon?: ReactNode
  children: ReactNode
}) {
  const colors = TONES[tone]

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${colors.pill}`}
    >
      {icon ?? (
        <span
          aria-hidden
          className={`size-1.5 rounded-full ${colors.dot}`}
        />
      )}
      {children}
    </span>
  )
}
