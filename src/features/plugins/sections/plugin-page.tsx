"use client"

import { useState } from "react"
import Link from "next/link"
import { ChevronRightIcon } from "lucide-react"
import { PageBar } from "@/components/page-bar"
import { SITE } from "@/config/site"
import { AuthorPanel } from "../components/author-panel"
import { Segmented } from "../components/editor/inputs"
import { PluginContents } from "../components/plugin-contents"
import { PluginHeader } from "../components/plugin-header"
import { PluginSource } from "../components/plugin-source"
import type { PluginDetail } from "../types"

interface PluginPageProps {
  /** Abre el sidebar (en el celular); lo da el marco. */
  onOpenSidebar: () => void
  plugin: PluginDetail
  /** El manifiesto en YAML (pestaña "Código"). */
  source: string
}

type View = "contents" | "source"

/**
 * /extensions/<slug>: la extensión, lo que trae (o su código) y cómo
 * instalarla. Su autor ve además su estado y las acciones para editarla,
 * publicarla o eliminarla.
 */
export function PluginPage({ onOpenSidebar, plugin, source }: PluginPageProps) {
  const [view, setView] = useState<View>("contents")

  return (
    <main className="flex min-w-0 flex-1 flex-col overflow-y-auto">
      <PageBar onOpenSidebar={onOpenSidebar}>
        <Link
          href={SITE.routes.extensions}
          className="shrink-0 rounded-md px-1.5 py-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          Extensiones
        </Link>
        <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
        <p className="truncate px-1.5 font-medium">{plugin.name}</p>
      </PageBar>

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
  )
}
