"use client"

import type { ComponentProps } from "react"
import { AppShell, type FrameData } from "@/connectors/app-shell"
import { PluginPage } from "@/features/plugins"

type PluginPageConnectorProps = { frame: FrameData } & Omit<
  ComponentProps<typeof PluginPage>,
  "onOpenSidebar"
>

/** /extensions/<slug>: la página de una extensión dentro del marco. */
export function PluginPageConnector({
  frame,
  ...screen
}: PluginPageConnectorProps) {
  return (
    <AppShell {...frame}>
      {(shell) => (
        <PluginPage
          {...screen}
          onOpenSidebar={shell.openSidebar}
        />
      )}
    </AppShell>
  )
}
