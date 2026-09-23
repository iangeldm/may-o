import type { ReactNode } from "react"
import Link from "next/link"
import { SITE } from "@/config/site"

interface AuthShellProps {
  title: string
  subtitle: string
  footer: ReactNode
  children: ReactNode
}

/** Marco de las páginas de acceso: marca, título, formulario y enlace al pie. */
export function AuthShell({
  title,
  subtitle,
  footer,
  children
}: AuthShellProps) {
  return (
    <main className="flex min-h-dvh flex-col px-4 py-6">
      <Link
        href={SITE.routes.home}
        className="w-fit font-heading text-xl font-semibold tracking-tight md:px-4"
      >
        {SITE.brand.name}
      </Link>

      <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
        <h1 className="font-heading text-4xl font-semibold tracking-tight text-balance">
          {title}
        </h1>
        <p className="mt-2 text-muted-foreground">{subtitle}</p>

        <div className="mt-8 flex flex-col gap-4">{children}</div>

        <p className="mt-8 text-sm text-muted-foreground">{footer}</p>
      </div>
    </main>
  )
}
