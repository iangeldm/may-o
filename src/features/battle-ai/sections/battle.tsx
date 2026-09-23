"use client"

import { useEffect, useRef, useState } from "react"
import { SITE } from "@/config/site"
import { AppShell, type ChatSummary, type Shell } from "@/features/chat"
import type { Profile } from "@/features/user"
import { BattleHeader } from "../components/battle-header"
import { BattleIntro } from "../components/battle-intro"
import { BattleResults } from "../components/battle-results"
import { KeyNotice } from "../components/key-notice"
import { ModelsPanel } from "../components/models-panel"
import { PromptPanel } from "../components/prompt-panel"
import { useRoundSeries } from "../hooks/use-round-series"
import { retryBattleChat, startBattleChat } from "../libs/battle-chat"
import { DEFAULT_INSTRUCTIONS } from "../libs/instructions"
import { createScrollSync } from "../libs/scroll-sync"
import type { BattleRun, LaneResult, LaneView } from "../types"

interface BattleProps {
  profile: Profile
  chats: ChatSummary[]
}

/** La batalla de modelos dentro del marco de la app (sidebar y menú). */
export function Battle({ profile, chats }: BattleProps) {
  return (
    <AppShell
      profile={profile}
      chats={chats}
    >
      {(shell) => (
        <BattleScreen
          shell={shell}
          hasProvider={profile.providers.length > 0}
        />
      )}
    </AppShell>
  )
}

/**
 * Arriba el panel de control (modelos y reto); abajo los resultados. Guarda
 * los modelos, las instrucciones, la ronda (con el chat de cada modelo,
 * enviado desde el clic), el resultado de cada card y cómo se ven las cards.
 * Al pelear baja sola hasta los resultados.
 */
function BattleScreen({
  shell,
  hasProvider
}: {
  shell: Shell
  hasProvider: boolean
}) {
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
  const series = useRoundSeries(run, restarts, busy, shell.models)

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
    if (!hasProvider) return shell.openSettings("providers")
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
      <BattleHeader onOpenSidebar={shell.openSidebar} />

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pt-4 pb-12 md:px-6 md:pt-8">
        <BattleIntro />

        {!hasProvider && (
          <KeyNotice onConnect={() => shell.openSettings("providers")} />
        )}

        <div className="grid gap-3 rounded-[28px] bg-sidebar p-3 md:grid-cols-[5fr_7fr] md:p-4">
          <ModelsPanel
            models={shell.models}
            failedProviders={shell.failedProviders}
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
            models={shell.models}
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
 * ¿Cambió algo? Si no, la batalla no se vuelve a pintar: así una card que
 * avisa lo mismo varias veces nunca entra en un bucle de renders.
 */
function sameResult(previous: LaneResult | undefined, next: LaneResult) {
  if (!previous) return false
  return (Object.keys(next) as (keyof LaneResult)[]).every(
    (key) => previous[key] === next[key]
  )
}
