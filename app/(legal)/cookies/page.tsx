import { SITE } from "@/config/site"
import { CookiesPolicy } from "@/features/legal"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Política de cookies",
  description: `Qué guarda ${SITE.brand.name} en tu navegador y para qué: solo cookies necesarias para tu sesión.`,
  path: SITE.routes.legal.cookies
})

export default function CookiesPage() {
  return <CookiesPolicy />
}
