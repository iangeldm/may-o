import Link from "next/link"
import { SITE } from "@/config/site"

/** "los Términos y condiciones y la Política de tratamiento de datos", con enlaces. */
export function LegalLinks() {
  return (
    <>
      los{" "}
      <Link
        href={SITE.routes.legal.terms}
        target="_blank"
        className="font-medium text-foreground underline underline-offset-4"
      >
        Términos y condiciones
      </Link>{" "}
      y la{" "}
      <Link
        href={SITE.routes.legal.privacy}
        target="_blank"
        className="font-medium text-foreground underline underline-offset-4"
      >
        Política de tratamiento de datos
      </Link>
    </>
  )
}
