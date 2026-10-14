import { useRef, useState } from "react"
import { ScrollView, StyleSheet, View, useWindowDimensions } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { PageBar } from "@/components/page-bar"
import { Text } from "@/components/ui/text"
import { SITE } from "@/config/site"
import { useShell } from "@/features/shell"
import { LAYOUT, RADIUS, TYPE, useTheme } from "@/theme"
import { KeyNotice, ModelsPanel, PromptPanel } from "../components/panels"
import { BattleResults } from "../components/results"
import { useRoundSeries } from "../hooks/use-round-series"
import { retryBattleChat, startBattleChat } from "../libs/battle-chat"
import { DEFAULT_INSTRUCTIONS } from "../libs/instructions"
import { isRunning } from "../libs/metrics"
import type { BattleRun, LaneResult, LaneView } from "../types"

/**
 * /battle (web: sections/battle.tsx): panel de control arriba, resultados
 * abajo. Cada ronda se envía desde el toque.
 */
export function BattleScreen() {
  const shell = useShell()
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const models = shell.battleModels
  const hasProvider = shell.profile.providers.length > 0
  const onConnectProvider = () => shell.openSettings("providers")

  const [selected, setSelected] = useState<string[]>([])
  const [instructions, setInstructions] = useState(DEFAULT_INSTRUCTIONS)
  const [webMode, setWebMode] = useState(false)
  const [run, setRun] = useState<BattleRun | null>(null)
  const [stopped, setStopped] = useState(false)
  const [restarts, setRestarts] = useState<Record<string, number>>({})
  const [results, setResults] = useState<Record<string, LaneResult>>({})
  const [view, setView] = useState<LaneView>("answer")
  const scroll = useRef<ScrollView>(null)
  const [resultsY, setResultsY] = useState(0)

  const busy = (run?.modelIds ?? []).some((id) =>
    isRunning(results[id]?.status)
  )
  const series = useRoundSeries(run, restarts, busy, models)
  const wide = width >= LAYOUT.md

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
      scroll.current?.scrollTo({ y: resultsY, animated: true })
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
    <View style={[styles.page, { paddingTop: insets.top }]}>
      <PageBar
        title="Batalla de modelos"
        onOpenSidebar={shell.openSidebar}
      />
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: wide ? 24 : 16, paddingTop: wide ? 32 : 16 }
        ]}
      >
        <View>
          <Text style={wide ? TYPE.displayWide : TYPE.display}>
            Compara modelos, lado a lado.
          </Text>
          <Text
            tone="muted"
            style={styles.subtitle}
          >
            Dale el mismo reto a varios modelos y compara la respuesta, el
            código, la página, la velocidad y el costo.
          </Text>
        </View>

        {!hasProvider && <KeyNotice onConnect={onConnectProvider} />}

        <View
          style={[
            styles.control,
            {
              backgroundColor: colors.sidebar,
              flexDirection: wide ? "row" : "column"
            }
          ]}
        >
          <View style={wide ? { flex: 5 } : undefined}>
            <ModelsPanel
              models={models}
              failedProviders={shell.failedProviders}
              selected={selected}
              onToggleModel={toggleModel}
              instructions={instructions}
              onInstructionsChange={setInstructions}
              busy={busy}
            />
          </View>
          <View style={wide ? { flex: 7 } : undefined}>
            <PromptPanel
              webMode={webMode}
              onWebModeChange={setWebMode}
              canStart={selected.length > 0}
              busy={busy}
              onStart={start}
              onStop={stop}
            />
          </View>
        </View>

        <View onLayout={(event) => setResultsY(event.nativeEvent.layout.y)}>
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
            onResult={saveResult}
            onRetry={retry}
          />
        </View>
      </ScrollView>
    </View>
  )
}

/** Sin cambios no se vuelve a pintar: una card que avisa lo mismo no entra en bucle. */
function sameResult(previous: LaneResult | undefined, next: LaneResult) {
  if (!previous) return false
  return (Object.keys(next) as (keyof LaneResult)[]).every(
    (key) => previous[key] === next[key]
  )
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: {
    width: "100%",
    maxWidth: 1280,
    alignSelf: "center",
    gap: 24,
    paddingBottom: 48
  },
  subtitle: { marginTop: 8, maxWidth: 672 },
  control: { gap: 12, borderRadius: RADIUS.frame, padding: 12 }
})
