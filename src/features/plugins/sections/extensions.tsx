"use client"

import { useState } from "react"
import Link from "next/link"
import { ShieldCheckIcon } from "lucide-react"
import { PageBar } from "@/components/page-bar"
import { SITE } from "@/config/site"
import { AppShell, type ShellData } from "@/features/shell"
import type { Skill } from "@/features/skills"
import type { Connection, ToolPermission } from "@/features/tools"
import type { CatalogConnector } from "@/libs/mcp/catalog"
import {
  type ConnectNotice,
  ExtensionsBrowser
} from "../components/extensions-browser"
import type {
  ExtensionsKind,
  ExtensionsScope
} from "../components/extensions-toolbar"
import type { PluginSummary } from "../types"

interface ExtensionsProps {
  shell: ShellData
  plugins: PluginSummary[]
  skills: Skill[]
  connections: Connection[]
  permissions: ToolPermission[]
  connectors: CatalogConnector[]
  notice?: ConnectNotice
  /** Extensiones esperando revisión (solo se muestra a admins). */
  pendingCount: number
  initialKind: ExtensionsKind
  initialScope: ExtensionsScope
}

export function Extensions({
  shell,
  plugins,
  skills,
  connections,
  permissions,
  connectors,
  notice,
  pendingCount,
  initialKind,
  initialScope
}: ExtensionsProps) {
  const [kind, setKind] = useState(initialKind)

  return (
    <AppShell data={shell}>
      {(frame) => (
        <main className="flex min-w-0 flex-1 flex-col overflow-y-auto">
          <PageBar onOpenSidebar={frame.openSidebar}>
            <p className="truncate font-medium">Extensiones</p>
          </PageBar>

          <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 pt-4 pb-16 md:px-6 md:pt-8">
            <header className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-4xl">
                  Extensiones
                </h1>
                <p className="mt-2 max-w-xl text-muted-foreground">
                  Enséñale a May-O a trabajar a tu manera y conéctalo con tus
                  herramientas.
                </p>
              </div>
              {shell.profile.isAdmin && (
                <Link
                  href={`${SITE.routes.extensions}/review`}
                  className="flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <ShieldCheckIcon className="size-4" />
                  Revisar
                  {pendingCount > 0 && (
                    <span className="rounded-full bg-foreground px-1.5 text-xs text-background tabular-nums">
                      {pendingCount}
                    </span>
                  )}
                </Link>
              )}
            </header>

            <ExtensionsBrowser
              kind={kind}
              onKindChange={setKind}
              showKinds
              initialScope={initialScope}
              plugins={plugins}
              skills={skills}
              connections={connections}
              permissions={permissions}
              connectors={connectors}
              notice={notice}
            />
          </div>
        </main>
      )}
    </AppShell>
  )
}
