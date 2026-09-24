import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { loadFrame } from "@/connectors/load-frame"
import { ExtensionsConnector } from "@/connectors/pages/extensions"
import {
  type ExtensionsKind,
  type ExtensionsScope,
  getPlugins
} from "@/features/plugins"
import { getSkills } from "@/features/skills"
import { getConnections, getToolPermissions } from "@/features/tools"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Extensiones",
  description: "Skills, conectores y extensiones para May-O.",
  noindex: true
})

const KINDS: ExtensionsKind[] = ["skills", "connectors", "extensions"]

// ?kind=skills|connectors|extensions y ?scope=mine|discover abren esa vista.
export default async function ExtensionsPage({
  searchParams
}: {
  searchParams: Promise<{ kind?: string; scope?: string }>
}) {
  const frame = await loadFrame()
  if (!frame) redirect(SITE.routes.signIn)

  const { kind, scope } = await searchParams
  const [plugins, skills, connections, permissions] = await Promise.all([
    getPlugins(),
    getSkills(),
    getConnections(),
    getToolPermissions()
  ])
  const pendingCount = frame.profile.isAdmin
    ? plugins.filter((plugin) => plugin.status === "pending").length
    : 0

  return (
    <ExtensionsConnector
      frame={frame}
      plugins={plugins}
      skills={skills}
      connections={connections}
      permissions={permissions}
      pendingCount={pendingCount}
      initialKind={KINDS.find((item) => item === kind) ?? "extensions"}
      initialScope={(scope === "mine" ? "mine" : "discover") as ExtensionsScope}
    />
  )
}
