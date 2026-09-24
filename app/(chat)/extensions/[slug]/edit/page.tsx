import { notFound, redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { loadFrame } from "@/connectors/load-frame"
import { PluginEditorConnector } from "@/connectors/pages/plugin-editor"
import { getPlugin, manifestToDraft } from "@/features/plugins"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Editar extensión",
  description: "Edita las skills y los servidores MCP de tu extensión.",
  noindex: true
})

// Solo su autor la edita; para el resto, la página no existe.
export default async function EditExtensionPage({
  params
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params

  const frame = await loadFrame()
  if (!frame) redirect(SITE.routes.signIn)

  const plugin = await getPlugin(slug)
  if (!plugin?.mine) notFound()

  return (
    <PluginEditorConnector
      frame={frame}
      pluginId={plugin.id}
      initialDraft={manifestToDraft(plugin.manifest)}
      wasPublished={plugin.status === "published"}
    />
  )
}
