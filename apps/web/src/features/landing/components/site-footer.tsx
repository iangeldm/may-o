import type { ReactNode } from "react"
import Link from "next/link"
import { VerlunSignature } from "@/components/verlun-signature"
import { SITE } from "@/config/site"
import { DataController, LEGAL_DOCUMENTS } from "@/features/legal"
import { NAV_LINKS } from "../libs/content"

const LINK = "text-muted-foreground transition-colors hover:text-foreground"

/**
 * El pie de la landing y de las páginas legales: la marca, tres columnas de
 * enlaces y una franja con el © y el responsable de los datos (Ley 1581).
 */
export function SiteFooter() {
  return (
    <footer className="mx-auto max-w-6xl px-4 pt-16 pb-8 md:px-6 md:pt-20">
      <div className="grid gap-12 sm:grid-cols-3 lg:grid-cols-[1.6fr_repeat(3,1fr)]">
        <div className="sm:col-span-3 lg:col-span-1">
          <Link
            href={SITE.routes.home}
            className="font-heading text-2xl font-semibold tracking-tight"
          >
            {SITE.brand.name}
          </Link>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted-foreground">
            {SITE.brand.tagline} Con modelos gratuitos o tus propias claves.
          </p>
          <a
            href={`mailto:${SITE.contact.email}`}
            className="mt-5 inline-block text-sm font-medium underline-offset-4 hover:underline"
          >
            {SITE.contact.email}
          </a>
          <p className="mt-1 text-sm text-muted-foreground">
            {SITE.location.display}
          </p>
          <VerlunSignature />
        </div>

        <FooterColumn title="Producto">
          {NAV_LINKS.map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                className={LINK}
              >
                {link.label}
              </a>
            </li>
          ))}
        </FooterColumn>

        <FooterColumn title="Cuenta">
          <li>
            <Link
              href={SITE.routes.chat}
              className={LINK}
            >
              Probar el chat
            </Link>
          </li>
          <li>
            <Link
              href={SITE.routes.signIn}
              className={LINK}
            >
              Iniciar sesión
            </Link>
          </li>
          <li>
            <Link
              href={SITE.routes.signUp}
              className={LINK}
            >
              Crear cuenta
            </Link>
          </li>
        </FooterColumn>

        <FooterColumn title="Legal">
          {LEGAL_DOCUMENTS.map((document) => (
            <li key={document.href}>
              <Link
                href={document.href}
                className={LINK}
              >
                {document.label}
              </Link>
            </li>
          ))}
        </FooterColumn>
      </div>

      <div className="mt-16 flex flex-col gap-2 rounded-2xl px-5 py-4 text-xs leading-relaxed text-muted-foreground md:flex-row md:items-center md:justify-between md:gap-6">
        <p className="shrink-0">
          © {new Date().getFullYear()} {SITE.brand.name} · Fase{" "}
          {SITE.brand.phase}
        </p>
        <DataController className="md:text-right" />
      </div>
    </footer>
  )
}

function FooterColumn({
  title,
  children
}: {
  title: string
  children: ReactNode
}) {
  return (
    <nav aria-label={title}>
      <h2 className="text-xs font-medium text-muted-foreground">{title}</h2>
      <ul className="mt-4 flex flex-col gap-2.5 text-sm">{children}</ul>
    </nav>
  )
}
