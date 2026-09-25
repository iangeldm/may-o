import type { ReactNode } from "react"
import Link from "next/link"
import type { SITE } from "@/config/site"

interface ItemCardProps {
  /** A dónde lleva la tarjeta (su página); sin él no es un enlace (vista previa). */
  href?: `${typeof SITE.routes.extensions}/${string}`
  icon: ReactNode
  title: string
  /** Junto al título: un comando "/…" o una marca. */
  badge?: ReactNode
  description: string
  /** La línea de abajo: "de May-O · 120 instalaciones". */
  meta: ReactNode
  /** Un estado con color al inicio de la línea de abajo ("Activa"). */
  status?: ReactNode
  action?: ReactNode
}

/** Toda la tarjeta es un enlace; la acción queda encima y funciona sola. */
export function ItemCard({
  href,
  icon,
  title,
  badge,
  description,
  meta,
  status,
  action
}: ItemCardProps) {
  return (
    <article className="group relative flex gap-3.5 rounded-2xl bg-background p-4 transition-shadow hover:shadow-sm">
      <div className="shrink-0">{icon}</div>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2 pr-9">
          {href ? (
            <Link
              href={href}
              className="truncate font-medium after:absolute after:inset-0 after:rounded-2xl"
            >
              {title}
            </Link>
          ) : (
            <p className="truncate font-medium">{title}</p>
          )}
          {badge}
        </div>
        <p className="mt-0.5 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
        <div className="mt-2 flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
          {status}
          <span className="truncate">{meta}</span>
        </div>
      </div>
      {action && (
        <div className="absolute top-3.5 right-3.5 z-10">{action}</div>
      )}
    </article>
  )
}

/** El cuadro del ícono para skills y conectores (tinta sobre wash). */
export function IconTile({ children }: { children: ReactNode }) {
  return (
    <span className="grid size-10 place-items-center rounded-xl bg-muted [&_svg]:size-5">
      {children}
    </span>
  )
}

/** "/traducir" como chip junto al nombre de una skill. */
export function CommandChip({ command }: { command: string }) {
  return (
    <code className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs">
      /{command}
    </code>
  )
}
