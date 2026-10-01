import { notFound, redirect } from "next/navigation"
import { stringify } from "yaml"
import { SITE } from "@/config/site"
import { PluginPage, getPlugin } from "@/features/plugins"
import { loadShell } from "@/features/shell/server"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Extensión",
  description: `Lo que trae una extensión de ${SITE.brand.name} y su código.`,
  noindex: true
})

// Una extensión. Si no existe o no se puede ver (privada de otra persona): 404.
export default async function ExtensionRoute({
  params
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params

  const shell = await loadShell()
  if (!shell) redirect(SITE.routes.signIn)

  const plugin = await getPlugin(slug)
  if (!plugin) notFound()

  return (
    <PluginPage
      shell={shell}
      plugin={plugin}
      source={stringify(plugin.manifest, { lineWidth: 0 })}
    />
  )
}
