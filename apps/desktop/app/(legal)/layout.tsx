import type { ReactNode } from "react"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { SITE } from "@/config/site"

/**
 * Las páginas legales (se abren desde el registro). El escritorio no tiene
 * landing: solo una barra para volver a la app.
 */
export default function LegalLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="sticky top-0 z-50 bg-background">
        <nav
          aria-label="Principal"
          className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 md:px-6"
        >
          <span className="font-heading text-xl font-semibold tracking-tight">
            {SITE.brand.name}
          </span>
          <Link
            href={SITE.routes.home}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            Volver a {SITE.brand.name}
          </Link>
        </nav>
      </header>
      <main>{children}</main>
    </>
  )
}
