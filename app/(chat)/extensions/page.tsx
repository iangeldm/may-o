import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import {
  Extensions,
  type ExtensionsKind,
  type ExtensionsScope,
  getPlugins
} from "@/features/plugins"
import { loadShell } from "@/features/shell/server"
import { getSkills } from "@/features/skills"
import { getConnections, getToolPermissions } from "@/features/tools"
import { getConnectors } from "@/features/tools/actions/get-connectors"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Extensiones",
  description: `Skills, conectores y extensiones para ${SITE.brand.name}.`,
  noindex: true
})

const KINDS: ExtensionsKind[] = ["skills", "connectors", "extensions"]

/*
 * ?kind=skills|connectors|extensions y ?scope=mine|discover abren esa vista.
 * ?connected=<nombre> u ?oauth_error=<motivo> llegan al volver de iniciar
 * sesión en un servicio (Notion, Gmail…).
 */
export default async function ExtensionsPage({
  searchParams
}: {
  searchParams: Promise<{
    kind?: string
    scope?: string
    connected?: string
    oauth_error?: string
  }>
}) {
  const shell = await loadShell()
  if (!shell) redirect(SITE.routes.signIn)

  const { kind, scope, connected, oauth_error } = await searchParams
  // Las mismas acciones que usa el marketplace dentro de Configuración.
  const [plugins, skills, connections, permissions, connectors] =
    await Promise.all([
      getPlugins(),
      getSkills(),
      getConnections(),
      getToolPermissions(),
      getConnectors()
    ])
  const pendingCount = shell.profile.isAdmin
    ? plugins.filter((plugin) => plugin.status === "pending").length
    : 0

  return (
    <Extensions
      shell={shell}
      plugins={plugins}
      skills={skills}
      connections={connections}
      permissions={permissions}
      connectors={connectors}
      notice={{ connected, error: oauth_error }}
      pendingCount={pendingCount}
      initialKind={KINDS.find((item) => item === kind) ?? "extensions"}
      initialScope={(scope === "mine" ? "mine" : "discover") as ExtensionsScope}
    />
  )
}
