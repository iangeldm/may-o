import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { loadFrame } from "@/connectors/load-frame"
import { PluginEditorConnector } from "@/connectors/pages/plugin-editor"
import { emptyDraft } from "@/features/plugins"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Crear extensión",
  description: "Crea skills y extensiones para May-O.",
  noindex: true
})

// ?kind=skill: "Crear skill" (una extensión con una skill).
// ?mode=code: abre directo en la pestaña Código.
export default async function NewExtensionPage({
  searchParams
}: {
  searchParams: Promise<{ kind?: string; mode?: string }>
}) {
  const frame = await loadFrame()
  if (!frame) redirect(SITE.routes.signIn)

  const { kind, mode } = await searchParams

  return (
    <PluginEditorConnector
      frame={frame}
      pluginId={null}
      initialDraft={emptyDraft()}
      wasPublished={false}
      initialMode={mode === "code" ? "code" : "form"}
      newTitle={kind === "skill" ? "Crear skill" : "Crear extensión"}
    />
  )
}
