import type { ReactNode } from "react"
import Link from "next/link"
import { SITE } from "@/config/site"
import { LEGAL_DOCUMENTS, legalDate } from "../libs/legal"

/** Una sección del documento: su ancla, el título y el texto. */
export interface LegalSection {
  id: string
  title: string
  content: ReactNode
}

interface LegalDocumentProps {
  title: string
  /** Lo esencial en pocas líneas, antes del texto completo. */
  summary: string[]
  sections: LegalSection[]
  /** La ruta de este documento: no se repite en "Otros documentos". */
  current: string
}

/**
 * Un documento legal para leer: título, vigencia, resumen, índice y las
 * secciones numeradas (el número sirve para citarlas).
 */
export function LegalDocument({
  title,
  summary,
  sections,
  current
}: LegalDocumentProps) {
  const others = LEGAL_DOCUMENTS.filter((document) => document.href !== current)

  return (
    <article className="mx-auto w-full max-w-3xl px-4 pt-10 pb-24 md:px-6 md:pt-16">
      <header>
        <h1 className="font-heading text-4xl font-semibold tracking-tight text-balance md:text-5xl">
          {title}
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Vigente desde el {legalDate(SITE.legal.version)} · {SITE.brand.name}
        </p>
      </header>

      <section
        aria-label="En pocas palabras"
        className="mt-8 rounded-2xl bg-sidebar p-5"
      >
        <h2 className="text-sm font-semibold">En pocas palabras</h2>
        <ul className="mt-3 flex list-disc flex-col gap-1.5 pl-5 text-sm leading-relaxed text-muted-foreground marker:text-muted-foreground">
          {summary.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>

      <nav
        aria-label="Contenido"
        className="mt-10"
      >
        <h2 className="text-xs font-medium text-muted-foreground">Contenido</h2>
        <ol className="mt-3 grid gap-x-8 gap-y-1.5 text-sm sm:grid-cols-2">
          {sections.map((section, index) => (
            <li key={section.id}>
              <a
                href={`#${section.id}`}
                className="text-muted-foreground transition-colors hover:text-foreground"
              >
                <span className="tabular-nums">{index + 1}.</span>{" "}
                {section.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div className="mt-12 flex flex-col gap-12">
        {sections.map((section, index) => (
          <section
            key={section.id}
            id={section.id}
            className="scroll-mt-28"
          >
            <h2 className="font-heading text-2xl font-semibold tracking-tight">
              <span className="text-muted-foreground tabular-nums">
                {index + 1}.
              </span>{" "}
              {section.title}
            </h2>
            <div className="mt-4 flex flex-col gap-4 leading-relaxed [&_a]:font-medium [&_a]:underline [&_a]:underline-offset-4 [&_li]:pl-1 [&_ol]:flex [&_ol]:list-decimal [&_ol]:flex-col [&_ol]:gap-2 [&_ol]:pl-5 [&_strong]:font-semibold [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-2 [&_ul]:pl-5">
              {section.content}
            </div>
          </section>
        ))}
      </div>

      <footer className="mt-16 rounded-2xl bg-sidebar p-5 text-sm">
        <p className="font-semibold">Otros documentos</p>
        <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1">
          {others.map((document) => (
            <li key={document.href}>
              <Link
                href={document.href}
                className="text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground"
              >
                {document.label}
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-muted-foreground">
          ¿Preguntas? Escríbenos a{" "}
          <a
            href={`mailto:${SITE.contact.email}`}
            className="font-medium text-foreground underline underline-offset-4"
          >
            {SITE.contact.email}
          </a>
          .
        </p>
      </footer>
    </article>
  )
}
