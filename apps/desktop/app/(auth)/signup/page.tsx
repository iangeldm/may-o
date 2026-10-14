import { SITE } from "@/config/site"
import { SignUp } from "@/features/user"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Crear cuenta",
  description: `Crea tu cuenta en ${SITE.brand.name}.`,
  noindex: true
})

export default function SignUpPage() {
  return <SignUp />
}
