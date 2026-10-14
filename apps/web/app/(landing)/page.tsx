import { SITE } from "@/config/site"
import { Landing } from "@/features/landing"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Tu asistente de IA por texto y voz",
  description: `${SITE.brand.name} es tu asistente de IA para el día a día: escríbele o háblale, con modelos gratuitos o tus propias claves de OpenAI, Anthropic, Google y más.`
})

export default function LandingPage() {
  return <Landing />
}
