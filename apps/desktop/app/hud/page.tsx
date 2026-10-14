import { AssistantHud } from "@/features/assistant"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "HUD",
  description: "El HUD del asistente de voz de May-O Desktop.",
  noindex: true
})

/** La cápsula flotante del asistente (electron/assistant.ts la muestra encima de todo). */
export default function HudPage() {
  return <AssistantHud />
}
