import { SITE } from "@/config/site"
import { PrivacyPolicy } from "@/features/legal"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Política de tratamiento de datos personales",
  description: `Cómo ${SITE.brand.name} trata tus datos personales, conforme a la Ley 1581 de 2012: qué datos, para qué, con quién y cómo ejercer tus derechos.`,
  path: SITE.routes.legal.privacy
})

export default function PrivacyPage() {
  return <PrivacyPolicy />
}
