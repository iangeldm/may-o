import { SITE } from "@/config/site"
import { Terms } from "@/features/legal"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Términos y condiciones",
  description: `Las reglas para usar ${SITE.brand.name}: tu cuenta, tus claves, el uso permitido y la responsabilidad.`,
  path: SITE.routes.legal.terms
})

export default function TermsPage() {
  return <Terms />
}
