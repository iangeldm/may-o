"use client"

import { getSkills } from "@/features/skills"
import { getConnections, getToolPermissions } from "@/features/tools"
import { getConnectors } from "@/features/tools/actions/get-connectors"
import { useActionData } from "@/hooks/use-action-data"
import { getPlugins } from "../actions/get-plugins"
import { ExtensionsBrowser } from "../components/extensions-browser"
import type {
  ExtensionsKind,
  ExtensionsScope
} from "../components/extensions-toolbar"

/**
 * El marketplace dentro de Configuración: el mismo de la página, sin las
 * pestañas del tipo (cada tipo es una sección del menú del modal). Carga sus
 * datos al abrirse.
 */
export function ExtensionsTab({
  kind,
  onKindChange,
  initialScope
}: {
  kind: ExtensionsKind
  onKindChange: (kind: ExtensionsKind) => void
  initialScope: ExtensionsScope
}) {
  const plugins = useActionData(getPlugins)
  const skills = useActionData(getSkills)
  const connections = useActionData(getConnections)
  const permissions = useActionData(getToolPermissions)
  const connectors = useActionData(getConnectors)
  const all = [plugins, skills, connections, permissions, connectors]

  if (all.some((item) => item.failed)) {
    return (
      <p className="text-sm text-muted-foreground">
        No pudimos cargar esta sección. Cierra y vuelve a abrir Configuración.
      </p>
    )
  }
  if (all.some((item) => item.data === null)) {
    return <p className="text-sm text-muted-foreground">Cargando…</p>
  }

  return (
    <ExtensionsBrowser
      kind={kind}
      onKindChange={onKindChange}
      showKinds={false}
      initialScope={initialScope}
      plugins={plugins.data ?? []}
      skills={skills.data ?? []}
      connections={connections.data ?? []}
      permissions={permissions.data ?? []}
      connectors={connectors.data ?? []}
    />
  )
}
