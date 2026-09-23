import Link from "next/link"
import { SITE } from "@/config/site"
import { NAV_LINKS } from "../libs/content"

export function SiteFooter() {
  return (
    <footer className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-12 md:flex-row md:items-start md:justify-between md:px-6">
      <div>
        <p className="font-heading text-xl font-semibold tracking-tight">
          {SITE.brand.name}
        </p>
        <p className="mt-2 max-w-xs text-sm text-muted-foreground">
          Tu asistente de IA por texto y por voz. En fase experimental.
        </p>
      </div>

      <nav
        aria-label="Pie de página"
        className="grid grid-cols-2 gap-x-12 gap-y-2 text-sm"
      >
        {NAV_LINKS.map((link) => (
          <a
            key={link.href}
            href={link.href}
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            {link.label}
          </a>
        ))}
        <Link
          href={SITE.routes.chat}
          className="text-muted-foreground transition-colors hover:text-foreground"
        >
          Probar el chat
        </Link>
        <Link
          href={SITE.routes.signIn}
          className="text-muted-foreground transition-colors hover:text-foreground"
        >
          Iniciar sesión
        </Link>
      </nav>

      <p className="text-sm text-muted-foreground md:text-right">
        © {new Date().getFullYear()} {SITE.brand.name}
      </p>
    </footer>
  )
}
