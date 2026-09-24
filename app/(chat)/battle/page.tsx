import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { loadFrame } from "@/connectors/load-frame"
import { BattleConnector } from "@/connectors/pages/battle"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Batalla de modelos",
  description: "Compara varios modelos de IA con el mismo prompt.",
  noindex: true
})

export default async function BattlePage() {
  const frame = await loadFrame()
  if (!frame) redirect(SITE.routes.signIn)

  return <BattleConnector frame={frame} />
}
