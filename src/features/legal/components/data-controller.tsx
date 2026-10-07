import { SITE } from "@/config/site"

const LINK =
  "underline-offset-4 transition-colors hover:text-foreground hover:underline"

/** "Responsable del tratamiento de datos: …": la línea que pide la Ley 1581. */
export function DataController({ className = "" }: { className?: string }) {
  return (
    <p className={className}>
      Responsable del tratamiento de datos: {SITE.legal.owner} ·{" "}
      {SITE.location.city}, {SITE.location.country} ·{" "}
      <a
        href={`mailto:${SITE.contact.email}`}
        className={LINK}
      >
        {SITE.contact.email}
      </a>{" "}
      · Ley 1581 de 2012
    </p>
  )
}
