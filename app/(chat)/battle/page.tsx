import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { Battle } from "@/features/battle-ai"
import { loadShell } from "@/features/shell/server"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Batalla de modelos",
  description: "Compara varios modelos de IA con el mismo prompt.",
  noindex: true
})

export default async function BattlePage() {
  const shell = await loadShell()
  if (!shell) redirect(SITE.routes.signIn)

  return <Battle shell={shell} />
}
