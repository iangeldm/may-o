"use client"

import { useEffect, useRef, useState } from "react"
import { KeyRoundIcon, MenuIcon } from "lucide-react"
import { SITE } from "@/config/site"
import { AppShell, type ShellData } from "@/features/shell"
import type { ModelInfo } from "@/libs/ai/models"
import { BattleResults } from "../components/battle-results"
import { ModelsPanel } from "../components/models-panel"
import { PromptPanel } from "../components/prompt-panel"
import { useRoundSeries } from "../hooks/use-round-series"
import { retryBattleChat, startBattleChat } from "../libs/battle-chat"
import { DEFAULT_INSTRUCTIONS } from "../libs/instructions"
import { createScrollSync } from "../libs/scroll-sync"
import type { BattleRun, LaneResult, LaneView } from "../types"

/** /battle: la batalla de modelos dentro del marco de la app. */
export function Battle({ shell }: { shell: ShellData }) {
  return (
    <AppShell data={shell}>
      {(frame) => (
        <BattleScreen
          models={frame.models}
          failedProviders={frame.failedProviders}
          hasProvider={shell.profile.providers.length > 0}
          onOpenSidebar={frame.openSidebar}
          onConnectProvider={() => frame.openSettings("providers")}
        />
      )}
    </AppShell>
  )
}

interface BattleScreenProps {
  models: ModelInfo[]
  failedProviders: string[]
  hasProvider: boolean
  onOpenSidebar: () => void
  onConnectProvider: () => void
}

/**
 * La batalla: panel de control arriba, resultados abajo. Cada ronda se envía
 * desde el clic.
 */
function BattleScreen({
  models,
  failedProviders,
  hasProvider,
  onOpenSidebar,
  onConnectProvider
}: BattleScreenProps) {
  const [selected, setSelected] = useState<string[]>([])
  const [instructions, setInstructions] = useState(DEFAULT_INSTRUCTIONS)
  const [webMode, setWebMode] = useState(false)
  const [run, setRun] = useState<BattleRun | null>(null)
  const [stopped, setStopped] = useState(false)
  const [restarts, setRestarts] = useState<Record<string, number>>({})
  const [results, setResults] = useState<Record<string, LaneResult>>({})
  const [view, setView] = useState<LaneView>("answer")
  const [syncScroll, setSyncScroll] = useState(true)
  const [scrollSync] = useState(createScrollSync)
  const resultsRef = useRef<HTMLDivElement>(null)

  const busy = (run?.modelIds ?? []).some(
    (id) =>
      results[id]?.status === "waiting" || results[id]?.status === "writing"
  )
  const series = useRoundSeries(run, restarts, busy, models)

  useEffect(() => scrollSync.setEnabled(syncScroll), [scrollSync, syncScroll])

  function toggleModel(modelId: string) {
    if (selected.includes(modelId)) {
      return setSelected(selected.filter((id) => id !== modelId))
    }
    if (selected.length < SITE.limits.battle.maxModels) {
      setSelected([...selected, modelId])
    }
  }

  function start(prompt: string) {
    if (!hasProvider) return onConnectProvider()
    if (selected.length === 0) return
    const startedAt = Date.now()
    setResults({})
    setRestarts({})
    setStopped(false)
    setView(webMode ? "preview" : "answer")
    setRun({
      id: crypto.randomUUID(),
      prompt,
      webMode,
      instructions,
      modelIds: selected,
      chats: Object.fromEntries(
        selected.map((modelId) => [
          modelId,
          startBattleChat({ modelId, prompt, webMode, instructions })
        ])
      ),
      startedAt
    })
    requestAnimationFrame(() =>
      resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
    )
  }

  function retry(modelId: string) {
    const chat = run?.chats[modelId]
    if (!run || !chat) return
    const startedAt = Date.now()
    retryBattleChat(chat, {
      modelId,
      prompt: run.prompt,
      webMode: run.webMode,
      instructions: run.instructions
    })
    setRestarts((current) => ({ ...current, [modelId]: startedAt }))
  }

  function stop() {
    for (const chat of Object.values(run?.chats ?? {})) void chat.stop()
    setStopped(true)
  }

  function saveResult(result: LaneResult) {
    setResults((current) =>
      sameResult(current[result.modelId], result)
        ? current
        : { ...current, [result.modelId]: result }
    )
  }

  return (
    <main className="flex min-w-0 flex-1 flex-col overflow-y-auto">
      <BattleHeader onOpenSidebar={onOpenSidebar} />

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pt-4 pb-12 md:px-6 md:pt-8">
        <BattleIntro />

        {!hasProvider && <KeyNotice onConnect={onConnectProvider} />}

        <div className="grid gap-3 rounded-[28px] bg-sidebar p-3 md:grid-cols-[5fr_7fr] md:p-4">
          <ModelsPanel
            models={models}
            failedProviders={failedProviders}
            selected={selected}
            onToggleModel={toggleModel}
            instructions={instructions}
            onInstructionsChange={setInstructions}
            busy={busy}
          />
          <PromptPanel
            webMode={webMode}
            onWebModeChange={setWebMode}
            canStart={selected.length > 0}
            busy={busy}
            onStart={start}
            onStop={stop}
          />
        </div>

        <div
          ref={resultsRef}
          className="scroll-mt-16"
        >
          <BattleResults
            models={models}
            selected={selected}
            run={run}
            restarts={restarts}
            stopped={stopped}
            results={results}
            series={series}
            view={view}
            onViewChange={setView}
            syncScroll={syncScroll}
            onSyncScrollChange={setSyncScroll}
            registerScroll={scrollSync.register}
            onResult={saveResult}
            onRetry={retry}
          />
        </div>
      </div>
    </main>
  )
}

/**
 * Sin cambios no se vuelve a pintar: una card que avisa lo mismo nunca entra en
 * un bucle.
 */
function sameResult(previous: LaneResult | undefined, next: LaneResult) {
  if (!previous) return false
  return (Object.keys(next) as (keyof LaneResult)[]).every(
    (key) => previous[key] === next[key]
  )
}

/** Barra superior, como la del chat: el título y el menú en móvil. */
function BattleHeader({ onOpenSidebar }: { onOpenSidebar: () => void }) {
  return (
    <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 bg-background px-3 md:px-6">
      <button
        type="button"
        onClick={onOpenSidebar}
        aria-label="Abrir menú"
        className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground md:hidden"
      >
        <MenuIcon className="size-5" />
      </button>
      <p className="min-w-0 flex-1 truncate text-sm font-medium">
        Batalla de modelos
      </p>
    </header>
  )
}

function BattleIntro() {
  return (
    <header>
      <h1 className="font-heading text-3xl font-semibold tracking-tight text-balance md:text-5xl">
        Compara modelos, lado a lado.
      </h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">
        Dale el mismo reto a varios modelos y compara la respuesta, el código,
        la página, la velocidad y el costo.
      </p>
    </header>
  )
}

/** Aviso cuando no hay ningún proveedor conectado: sin él no hay modelos. */
function KeyNotice({ onConnect }: { onConnect: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-info/10 px-4 py-3 text-sm text-info">
      <KeyRoundIcon className="size-4 shrink-0" />
      <p className="min-w-0 flex-1 font-medium">
        Para elegir modelos conecta un proveedor. OpenRouter tiene modelos
        gratis.
      </p>
      <button
        type="button"
        onClick={onConnect}
        className="rounded-lg bg-foreground px-3 py-1.5 font-medium text-background transition-opacity hover:opacity-85"
      >
        Conectar proveedor
      </button>
    </div>
  )
}
