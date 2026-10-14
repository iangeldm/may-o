import { notFound, redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { PluginEditor, getPlugin, manifestToDraft } from "@/features/plugins"
import { loadShell } from "@/features/shell/server"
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

  const shell = await loadShell()
  if (!shell) redirect(SITE.routes.signIn)

  const plugin = await getPlugin(slug)
  if (!plugin?.mine) notFound()

  return (
    <PluginEditor
      shell={shell}
      pluginId={plugin.id}
      initialDraft={manifestToDraft(plugin.manifest)}
      wasPublished={plugin.status === "published"}
    />
  )
}
