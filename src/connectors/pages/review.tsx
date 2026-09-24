"use client"

import type { ComponentProps } from "react"
import { AppShell, type FrameData } from "@/connectors/app-shell"
import { Review } from "@/features/plugins"

type ReviewConnectorProps = { frame: FrameData } & Omit<
  ComponentProps<typeof Review>,
  "onOpenSidebar"
>

/** /extensions/review: la cola de revisión dentro del marco. */
export function ReviewConnector({ frame, ...screen }: ReviewConnectorProps) {
  return (
    <AppShell {...frame}>
      {(shell) => (
        <Review
          {...screen}
          onOpenSidebar={shell.openSidebar}
        />
      )}
    </AppShell>
  )
}
