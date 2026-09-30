"use client"

import Link from "next/link"
import { ShieldCheckIcon } from "lucide-react"
import { SITE } from "@/config/site"
import { getSkills } from "@/features/skills"
import { getConnections, getToolPermissions } from "@/features/tools"
import { getConnectors } from "@/features/tools/actions/get-connectors"
import type { ConnectNotice } from "@/features/user"
import { useActionData } from "@/hooks/use-action-data"
import { getPlugins } from "../actions/get-plugins"
import { ExtensionsBrowser } from "../components/extensions-browser"
import type {
  ExtensionsKind,
  ExtensionsScope
} from "../components/extensions-toolbar"

interface ExtensionsTabProps {
  kind: ExtensionsKind
  onKindChange: (kind: ExtensionsKind) => void
  initialScope: ExtensionsScope
  /** Al volver de iniciar sesión en un servicio: se abre Conectores con el aviso. */
  notice?: ConnectNotice
  /** Muestra "Revisar" con las extensiones que esperan revisión. */
  isAdmin: boolean
}

/**
 * El marketplace dentro de Configuración (cada tipo es una sección del menú
 * del modal). Carga sus datos al abrirse.
 */
export function ExtensionsTab({
  kind,
  onKindChange,
  initialScope,
  notice,
  isAdmin
}: ExtensionsTabProps) {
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

  const pending = (plugins.data ?? []).filter(
    (plugin) => plugin.status === "pending"
  ).length

  return (
    <div className="flex flex-col gap-4">
      {isAdmin && (
        <Link
          href={`${SITE.routes.extensions}/review`}
          className="flex h-9 w-fit items-center gap-2 rounded-lg bg-sidebar px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ShieldCheckIcon className="size-4" />
          Revisar extensiones
          {pending > 0 && (
            <span className="rounded-full bg-foreground px-1.5 text-xs text-background tabular-nums">
              {pending}
            </span>
          )}
        </Link>
      )}
      <ExtensionsBrowser
        kind={kind}
        onKindChange={onKindChange}
        initialScope={initialScope}
        plugins={plugins.data ?? []}
        skills={skills.data ?? []}
        connections={connections.data ?? []}
        permissions={permissions.data ?? []}
        connectors={connectors.data ?? []}
        notice={notice}
      />
    </div>
  )
}
