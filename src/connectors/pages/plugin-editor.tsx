"use client"

import type { ComponentProps } from "react"
import { AppShell, type FrameData } from "@/connectors/app-shell"
import { PluginEditor } from "@/features/plugins"

type PluginEditorConnectorProps = { frame: FrameData } & Omit<
  ComponentProps<typeof PluginEditor>,
  "onOpenSidebar"
>

/** /extensions/new y /edit: el editor de extensiones dentro del marco. */
export function PluginEditorConnector({
  frame,
  ...screen
}: PluginEditorConnectorProps) {
  return (
    <AppShell {...frame}>
      {(shell) => (
        <PluginEditor
          {...screen}
          onOpenSidebar={shell.openSidebar}
        />
      )}
    </AppShell>
  )
}
