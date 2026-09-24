import { notFound, redirect } from "next/navigation"
import { stringify } from "yaml"
import { SITE } from "@/config/site"
import { loadFrame } from "@/connectors/load-frame"
import { PluginPageConnector } from "@/connectors/pages/plugin"
import { getPlugin } from "@/features/plugins"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Extensión",
  description: "Lo que trae una extensión de May-O y su código.",
  noindex: true
})

// Una extensión. Si no existe o no se puede ver (privada de otra persona): 404.
export default async function ExtensionRoute({
  params
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params

  const frame = await loadFrame()
  if (!frame) redirect(SITE.routes.signIn)

  const plugin = await getPlugin(slug)
  if (!plugin) notFound()

  return (
    <PluginPageConnector
      frame={frame}
      plugin={plugin}
      source={stringify(plugin.manifest, { lineWidth: 0 })}
    />
  )
}
