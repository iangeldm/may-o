import type { ReactNode } from "react"
import { SiteFooter, SiteHeader } from "@/features/landing"

/** Las páginas legales usan la misma cabecera y el mismo pie de la landing. */
export default function LegalLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main>{children}</main>
      <SiteFooter />
    </>
  )
}
