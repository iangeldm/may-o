import { SITE } from "@/config/site"

/** Los documentos legales, en el orden en que se enlazan. */
export const LEGAL_DOCUMENTS = [
  {
    href: SITE.routes.legal.privacy,
    label: "Política de tratamiento de datos personales"
  },
  { href: SITE.routes.legal.terms, label: "Términos y condiciones" },
  { href: SITE.routes.legal.cookies, label: "Política de cookies" }
] as const

/** Lo que el documento muestra si un dato del responsable aún no está en `SITE`. */
export const ON_REQUEST = "a solicitud por correo"

/** "2026-10-01" → "1 de octubre de 2026" (sin zona horaria: es una fecha). */
export function legalDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number)
  return new Intl.DateTimeFormat(SITE.site.locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC"
  }).format(new Date(Date.UTC(year, month - 1, day)))
}
