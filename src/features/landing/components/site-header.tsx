import Link from "next/link"
import { FlaskConicalIcon } from "lucide-react"
import { SITE } from "@/config/site"
import { NAV_LINKS } from "../libs/content"
import { ChatCta } from "./chat-cta"

/** Cabecera fija: aviso de fase experimental y menú. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 bg-background">
      <p className="flex items-center justify-center gap-2 bg-warning/10 px-4 py-2 text-center text-xs text-warning sm:text-sm">
        <FlaskConicalIcon
          aria-hidden
          className="size-3.5 shrink-0"
        />
        <span>
          <strong className="font-semibold">{SITE.brand.phase}.</strong>{" "}
          <span className="whitespace-nowrap">{SITE.brand.name}</span> todavía
          tiene fallos y cambia seguido.
        </span>
      </p>

      <nav
        aria-label="Principal"
        className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 md:px-6"
      >
        <Link
          href={SITE.routes.home}
          className="rounded-md font-heading text-xl font-semibold tracking-tight"
        >
          {SITE.brand.name}
        </Link>

        <ul className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                className="rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                {link.label}
              </a>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-1">
          <Link
            href={SITE.routes.signIn}
            className="inline-flex rounded-full px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:px-4"
          >
            Iniciar sesión
          </Link>
          <ChatCta size="sm" />
        </div>
      </nav>
    </header>
  )
}
