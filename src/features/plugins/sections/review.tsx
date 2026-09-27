"use client"

import { useState } from "react"
import Link from "next/link"
import { ChevronRightIcon } from "lucide-react"
import { PageBar } from "@/components/page-bar"
import { SITE } from "@/config/site"
import { AppShell, type ShellData } from "@/features/shell"
import { ReviewCard } from "../components/review-card"
import type { PluginDetail } from "../types"

interface ReviewProps {
  shell: ShellData
  queue: PluginDetail[]
}

/** /extensions/review: la cola de extensiones por aprobar (solo admins). */
export function Review({ shell, queue }: ReviewProps) {
  const [pending, setPending] = useState(queue)

  return (
    <AppShell data={shell}>
      {(frame) => (
        <main className="flex min-w-0 flex-1 flex-col overflow-y-auto">
          <PageBar onOpenSidebar={frame.openSidebar}>
            <Link
              href={SITE.routes.extensions}
              className="shrink-0 rounded-md px-1.5 py-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              Extensiones
            </Link>
            <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
            <p className="truncate px-1.5 font-medium">Revisión</p>
          </PageBar>

          <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 pt-4 pb-12 md:px-6 md:pt-8">
            <header>
              <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-5xl">
                Revisión
              </h1>
              <p className="mt-2 max-w-2xl text-muted-foreground">
                Lee cada skill y cada servidor antes de publicar: busca
                instrucciones engañosas y direcciones que no correspondan.
              </p>
            </header>

            {pending.length === 0 ? (
              <p className="rounded-[28px] bg-sidebar px-6 py-14 text-center text-sm text-muted-foreground">
                No hay extensiones esperando revisión.
              </p>
            ) : (
              <ul className="flex flex-col gap-4">
                {pending.map((plugin) => (
                  <ReviewCard
                    key={plugin.id}
                    plugin={plugin}
                    onDone={() =>
                      setPending((current) =>
                        current.filter((item) => item.id !== plugin.id)
                      )
                    }
                  />
                ))}
              </ul>
            )}
          </div>
        </main>
      )}
    </AppShell>
  )
}
