import { SITE } from "@/config/site"
import { SignIn } from "@/features/user"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Iniciar sesión",
  description: `Entra a ${SITE.brand.name}.`,
  noindex: true
})

// `?error=google`: avisa que falló el inicio con Google.
export default async function SignInPage({
  searchParams
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const { error } = await searchParams

  return <SignIn googleError={error === "google"} />
}
