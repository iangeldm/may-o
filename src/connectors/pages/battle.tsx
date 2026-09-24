"use client"

import { AppShell, type FrameData } from "@/connectors/app-shell"
import { Battle } from "@/features/battle-ai"

/** /battle: la batalla dentro del marco, con los modelos que carga el marco. */
export function BattleConnector({ frame }: { frame: FrameData }) {
  return (
    <AppShell {...frame}>
      {(shell) => (
        <Battle
          models={shell.models}
          failedProviders={shell.failedProviders}
          hasProvider={frame.profile.providers.length > 0}
          onOpenSidebar={shell.openSidebar}
          onConnectProvider={() => shell.openSettings("providers")}
        />
      )}
    </AppShell>
  )
}
