"use client"

import { useState } from "react"
import { Markdown } from "@/components/markdown"
import { PageBar } from "@/components/page-bar"
import { SITE } from "@/config/site"
import { AppShell, type ShellData } from "@/features/shell"
import { AuthorPanel } from "../components/author-panel"
import { Segmented } from "../components/editor/inputs"
import { PluginContents } from "../components/plugin-contents"
import { PluginHeader } from "../components/plugin-header"
import type { PluginDetail } from "../types"

interface PluginPageProps {
  shell: ShellData
  plugin: PluginDetail
  source: string
}

type View = "contents" | "source"

export function PluginPage({ shell, plugin, source }: PluginPageProps) {
  const [view, setView] = useState<View>("contents")

  return (
    <AppShell data={shell}>
      {(frame) => (
        <main className="flex min-w-0 flex-1 flex-col overflow-y-auto">
          <PageBar
            onOpenSidebar={frame.openSidebar}
            title={plugin.name}
            parent={{ href: SITE.routes.extensions, label: "Extensiones" }}
          />

          <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 pt-4 pb-12 md:px-6 md:pt-8">
            <PluginHeader plugin={plugin} />
            {plugin.mine && <AuthorPanel plugin={plugin} />}

            <div className="w-64">
              <Segmented<View>
                label="Ver"
                value={view}
                options={[
                  { value: "contents", label: "Contenido" },
                  { value: "source", label: "Código" }
                ]}
                onChange={setView}
              />
            </div>

            <div className="rounded-[28px] bg-sidebar p-3 md:p-4">
              {view === "contents" ? (
                <PluginContents manifest={plugin.manifest} />
              ) : (
                <PluginSource source={source} />
              )}
            </div>
          </div>
        </main>
      )}
    </AppShell>
  )
}

function PluginSource({ source }: { source: string }) {
  return (
    <div className="rounded-2xl bg-background p-2 text-sm">
      <Markdown
        text={`\`\`\`yaml\n${source}\`\`\``}
        isWriting={false}
      />
    </div>
  )
}
