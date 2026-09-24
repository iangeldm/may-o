"use client"

import type { ComponentProps } from "react"
import { AppShell, type FrameData } from "@/connectors/app-shell"
import { Extensions } from "@/features/plugins"
import {
  type Connection,
  ConnectionsPanel,
  type ToolPermission
} from "@/features/tools"

type ExtensionsConnectorProps = {
  frame: FrameData
  connections: Connection[]
  permissions: ToolPermission[]
} & Omit<
  ComponentProps<typeof Extensions>,
  "profile" | "onOpenSidebar" | "connectionCount" | "renderConnections"
>

/**
 * /extensions dentro del marco. Une extensiones ⇄ herramientas: Mías →
 * Conectores muestra el panel de conexiones de la feature tools.
 */
export function ExtensionsConnector({
  frame,
  connections,
  permissions,
  ...screen
}: ExtensionsConnectorProps) {
  return (
    <AppShell {...frame}>
      {(shell) => (
        <Extensions
          {...screen}
          profile={frame.profile}
          onOpenSidebar={shell.openSidebar}
          connectionCount={connections.length}
          renderConnections={(start) => (
            <ConnectionsPanel
              key={start?.key}
              connections={connections}
              permissions={permissions}
              startWith={start?.server ?? null}
            />
          )}
        />
      )}
    </AppShell>
  )
}
