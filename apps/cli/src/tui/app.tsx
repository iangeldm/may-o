import type { UIMessage } from "ai"
import { Box, Text, useApp, useInput, useWindowSize } from "ink"
import { useEffect, useMemo, useRef, useState } from "react"
import { computeInsights, formatInsights } from "@may-o/agent"
import type { AgentEvent } from "@may-o/agent/protocol"
import { signOut } from "../account"
import type { Answers, Backend, ThreadInfo } from "../backend"
import { cachedModel, detectLocal, rememberModel } from "../catalog"
import {
  type CommandInfo,
  extraCommands,
  helpText,
  listAgents,
  parseCommand,
  unknownCommand
} from "../commands"
import {
  type CliConfig,
  type PermissionMode,
  readConfig,
  writeConfig
} from "../config"
import { fixInstall, formatChecks, runDoctor } from "../doctor"
import { pushHistory, readHistory } from "../history"
import { attachmentText, listFiles, listFolders } from "../mentions"
import {
  EMPTY_METRICS,
  type SessionMetrics,
  addTurn,
  metricParts
} from "../metrics"
import { type ResolvedModel, resolveModel } from "../models"
import { backup, startServeInBackground } from "../ops"
import { findProvider } from "../providers"
import { type ShellRun, runShell, shellContext } from "../shell"
import type { PendingApproval, PendingQuestion, TurnOutcome } from "../turn"
import {
  Brand,
  Footer,
  Header,
  MetaRow,
  SIDEBAR_WIDTH,
  Sidebar
} from "./chrome"
import { Composer, type ComposerMode } from "./composer/composer"
import {
  AgentsDialog,
  PaletteDialog,
  SessionsDialog,
  SkillsDialog,
  TextDialog
} from "./dialogs/lists"
import { LoginDialog } from "./dialogs/login"
import { ModelsDialog } from "./dialogs/models"
import { ProvidersDialog } from "./dialogs/providers"
import { ServerDialog } from "./dialogs/server"
import { ThemeDialog } from "./dialogs/theme"
import { useMouseCapture, useWheel } from "./mouse"
import { ApprovalPrompt, ClarifyPrompt, PlanPrompt } from "./prompts"
import { ThemeContext, pickTheme, themeId, useTheme } from "./theme"
import { Transcript, type TranscriptItem } from "./transcript"
import { Select } from "./ui/select"
import { Spinner, type Toast, Toasts } from "./ui/toast"

/*
 * La TUI de `mayo`, a pantalla completa. Al empezar: la marca, un saludo,
 * la caja donde escribes y, si falta, cómo conectarte (nunca te bloquea
 * pidiendo una clave). En una conversación: arriba dónde trabaja, en medio
 * la conversación (con scroll), al lado lo que pasa (≥120 columnas) y abajo
 * la caja con el perfil, el modo y el modelo. Los diálogos (/models,
 * /providers, /sessions, /server, ctrl+p) se abren encima. Trabaja igual en
 * este equipo o en un `mayo serve` remoto (Backend).
 *
 * Las teclas son directas (ctrl+letra), sin prefijo. En la terminal ctrl+m
 * es Enter, ctrl+i es Tab, ctrl+h es borrar y ctrl+j salto de línea (el
 * teclado manda lo mismo), así que no se usan para nada más; ctrl+m abre
 * los modelos solo en terminales con el teclado kitty, que sí lo distinguen.
 */

interface Props {
  backend: Backend
  /** Local: el modelo ya resuelto (o null). */
  resolved: ResolvedModel | null
  /** Remoto: el modelo de tus ajustes en el servidor. */
  remoteModel?: string | null
  config: CliConfig
  initialPrompt?: string
  /** Abrir con ese diálogo (`mayo setup` → providers). */
  initialDialog?: "providers" | "login"
  /** Por qué no hay modelo (el guardado no resolvió). */
  modelError?: string
}

type Dialog =
  | { kind: "models" }
  | { kind: "fallback" }
  | { kind: "providers" }
  | { kind: "login" }
  | { kind: "sessions" }
  | { kind: "palette" }
  | { kind: "agents" }
  | { kind: "skills" }
  | { kind: "server" }
  | { kind: "theme" }
  | { kind: "text"; title: string; text: string }

const MODES: PermissionMode[] = ["manual", "auto", "plan"]

let nextId = 0
const uid = (prefix: string) => `${prefix}${Date.now()}-${nextId++}`

const asItems = (messages: UIMessage[]): TranscriptItem[] =>
  messages.map((message) => ({
    kind: "message",
    id: uid(message.id),
    message
  }))

export function App({
  backend,
  resolved: initialModel,
  remoteModel: initialRemoteModel = null,
  config,
  initialPrompt,
  initialDialog,
  modelError
}: Props) {
  const { exit } = useApp()
  const { columns, rows } = useWindowSize()
  const cols = columns || 100
  const height = rows || 30
  const remote = backend.kind === "remote"

  const [threadId, setThreadId] = useState(backend.threadId)
  const [info, setInfo] = useState<ThreadInfo | null>(null)
  const [resolved, setResolved] = useState(initialModel)
  const [remoteModel, setRemoteModel] = useState(initialRemoteModel)
  const [mode, setMode] = useState<PermissionMode>(config.mode ?? "manual")
  const [items, setItems] = useState<TranscriptItem[]>([])
  const [live, setLive] = useState<UIMessage | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [startedAt, setStartedAt] = useState(0)
  const [approvals, setApprovals] = useState<PendingApproval[]>([])
  const [questions, setQuestions] = useState<PendingQuestion[]>([])
  const [history, setHistory] = useState(() => readHistory(backend.folder))
  const [metrics, setMetrics] = useState<SessionMetrics>(EMPTY_METRICS)
  const [dialog, setDialog] = useState<Dialog | null>(
    initialDialog ? { kind: initialDialog } : null
  )
  const [toasts, setToasts] = useState<Toast[]>([])
  const [scrollBack, setScrollBack] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const [reasoning, setReasoning] = useState(false)
  const [sidebar, setSidebar] = useState(config.sidebar ?? false)
  const [pendingShell, setPendingShell] = useState<ShellRun[]>([])
  const [inject, setInject] = useState<{ text: string; nonce: number }>()
  const [themeChoice, setThemeChoice] = useState(config.theme ?? "auto")
  /** El tema que se está probando en /theme (sin guardar). */
  const [themePreview, setThemePreview] = useState<string | null>(null)
  const [fallbacks, setFallbacks] = useState<string[]>(() => [
    ...new Set([
      ...(config.fallbackModel ? [config.fallbackModel] : []),
      ...(config.fallbackModels ?? [])
    ])
  ])
  const hasModel = Boolean(resolved || remoteModel)
  const [homeFocus, setHomeFocus] = useState<"card" | "composer">(
    hasModel || remote ? "composer" : "card"
  )
  const [locals, setLocals] = useState<Awaited<ReturnType<typeof detectLocal>>>(
    []
  )

  const abort = useRef<AbortController | null>(null)
  const lastCtrlC = useRef(0)
  const scroll = useRef({ max: 0, viewport: 10 })
  /** Cuándo llegó el primer texto del turno (para los tokens por segundo). */
  const firstText = useRef<number | null>(null)
  const fileCache = useRef<string[] | null>(null)
  /** Lo que ya respondiste mientras quedan permisos o preguntas. */
  const answered = useRef<Required<Answers>>({ approvals: [], answers: [] })

  const theme = useMemo(
    () => pickTheme(themePreview ?? themeChoice),
    [themePreview, themeChoice]
  )
  const extra = useMemo(
    () =>
      backend.dataDir ? extraCommands(backend.dataDir, backend.folder) : [],
    [backend]
  )
  const agents = useMemo(
    () =>
      listAgents(backend.dataDir ?? "", remote ? "" : backend.folder).filter(
        (agent) => backend.dataDir || agent.builtIn
      ),
    [backend]
  )
  const sources = useMemo(
    () => ({
      extra,
      agents,
      // En un servidor remoto, tus archivos de aquí no le sirven al agente de allá.
      files: () =>
        remote ? [] : (fileCache.current ??= listFiles(backend.folder)),
      folders: () =>
        remote
          ? []
          : listFolders((fileCache.current ??= listFiles(backend.folder)))
    }),
    [extra, agents, backend]
  )

  const notify = (text: string, tone: Toast["tone"] = "info") => {
    const id = nextId++
    setToasts((all) => [...all, { id, text, tone }])
    setTimeout(
      () => setToasts((all) => all.filter((toast) => toast.id !== id)),
      tone === "error" ? 7000 : 4000
    )
  }

  /** Lee la conversación actual otra vez (al abrir, al cambiar de una a otra). */
  const reload = async () => {
    const [messages, thread] = await Promise.all([
      backend.messages(),
      backend.thread()
    ])
    setItems(asItems(messages))
    setInfo(thread)
    if (thread) setMode(thread.permissionMode)
    setLive(null)
    setScrollBack(0)
  }

  useEffect(() => {
    void reload()
      .catch((error: Error) => notify(error.message, "error"))
      .then(() => {
        if (initialPrompt) submit(initialPrompt, "normal")
      })
    if (modelError) notify(modelError, "warning")
    if (!hasModel && !remote) void detectLocal().then(setLocals)
    // Solo al abrir.
  }, [])

  // --- Turnos -------------------------------------------------------------------

  const finish = (outcome: TurnOutcome & { mode?: PermissionMode }) => {
    const entry = resolved ? cachedModel(resolved.id) : undefined
    setMetrics((all) =>
      addTurn(all, {
        usage: outcome.usage,
        lastStep: outcome.lastStep,
        cost: outcome.cost,
        pricing: entry?.pricing,
        firstTokenAt: firstText.current,
        finishedAt: Date.now()
      })
    )
    if (outcome.mode) setMode(outcome.mode)
    if (outcome.approvals.length > 0 || outcome.questions.length > 0) {
      // Queda viva hasta que respondas.
      setLive(outcome.message)
      setApprovals(outcome.approvals)
      setQuestions(outcome.questions)
    } else {
      setLive(null)
      const done = outcome.message
      if (done)
        setItems((all) => [
          ...all,
          { kind: "message", id: uid(done.id), message: done }
        ])
    }
    if (outcome.error) notify(outcome.error, "error")
  }

  /** Un turno (con texto) o seguir tras responder lo pendiente. */
  const turn = async (
    input: { text?: string; attachments?: string } & Answers
  ) => {
    if (!hasModel && !remote) {
      notify("Primero conecta un modelo: tu cuenta, una clave o uno local.")
      setDialog({ kind: "providers" })
      return
    }
    setBusy(true)
    setStatus(null)
    setStartedAt(Date.now())
    firstText.current = null
    setScrollBack(0)
    const controller = new AbortController()
    abort.current = controller
    if (input.text !== undefined) {
      const parts: UIMessage["parts"] = [{ type: "text", text: input.text }]
      if (input.attachments)
        parts.push({ type: "text", text: input.attachments })
      setItems((all) => [
        ...all,
        {
          kind: "message",
          id: uid("q"),
          message: { id: "q", role: "user", parts }
        }
      ])
    }
    const outcome = await backend
      .send(input, {
        resolved,
        config: readConfig(),
        abortSignal: controller.signal,
        onMessage: (message) => {
          if (
            firstText.current === null &&
            message.parts.some((part) => part.type === "text" && part.text)
          )
            firstText.current = Date.now()
          setLive(message)
        },
        onEvent: (event: AgentEvent) => {
          if (event.type === "session.status" && event.status === "retry") {
            setStatus(
              `El proveedor no responde: reintento ${event.attempt ?? ""}${event.detail ? ` · ${event.detail}` : ""}`
            )
          }
          if (event.type === "model.fallback")
            setStatus(`Siguió con ${event.to}: ${event.reason}`)
        }
      })
      .catch((error: Error): TurnOutcome => ({
        message: null,
        approvals: [],
        questions: [],
        error: error.message,
        usage: null
      }))
    abort.current = null
    finish(outcome)
    void backend
      .thread()
      .then((thread) => {
        setInfo(thread)
        if (thread) setMode(thread.permissionMode)
      })
      .catch(() => undefined)
    setStatus(null)
    setBusy(false)
  }

  /** Cuando ya respondiste todo lo pendiente, el turno sigue. */
  const continueIfReady = (
    nextApprovals: PendingApproval[],
    nextQuestions: PendingQuestion[]
  ) => {
    setApprovals(nextApprovals)
    setQuestions(nextQuestions)
    if (nextApprovals.length > 0 || nextQuestions.length > 0) return
    const answers = answered.current
    answered.current = { approvals: [], answers: [] }
    void turn(answers)
  }

  const onApproval = (answer: "yes" | "always" | "no") => {
    const [current, ...rest] = approvals
    if (!current) return
    if (answer === "always") {
      const result = backend.allowAlways(current.tool, current.input)
      notify(
        "error" in result
          ? result.error
          : `Desde ahora «${result.prefix}…» corre sin preguntar.`,
        "error" in result ? "warning" : "success"
      )
    }
    answered.current.approvals.push({
      approvalId: current.approvalId,
      approved: answer !== "no"
    })
    continueIfReady(rest, questions)
  }

  const onQuestion = (output: unknown) => {
    const [current, ...rest] = questions
    if (!current) return
    answered.current.answers.push({
      toolCallId: current.toolCallId,
      tool: current.tool,
      output
    })
    continueIfReady(approvals, rest)
  }

  // --- Modelos, sesiones, comandos ---------------------------------------------

  const chooseModel = async (id: string) => {
    if (remote) {
      const result = await backend.setModel(id)
      if ("error" in result) return notify(result.error, "error")
      setRemoteModel(id)
    } else {
      const next = await resolveModel(id, readConfig())
      if ("error" in next) return notify(next.error, "error")
      rememberModel(id)
      setResolved(next)
    }
    setDialog(null)
    setHomeFocus("composer")
    notify(`Modelo: ${id.slice(id.indexOf(":") + 1)}`, "success")
  }

  const openThread = async (id: string) => {
    backend.open(id)
    setThreadId(id)
    setDialog(null)
    await reload().catch((error: Error) => notify(error.message, "error"))
  }

  const startNew = async () => {
    setDialog(null)
    try {
      await backend.newThread(mode)
      setThreadId(backend.threadId)
      await reload()
    } catch (error) {
      notify((error as Error).message, "error")
    }
  }

  /** /clear: contexto limpio. Conversación nueva, sin tokens ni `!` pendientes. */
  const clearContext = async () => {
    if (busy) return notify("Espera a que termine (esc lo detiene).", "warning")
    await startNew()
    setMetrics(EMPTY_METRICS)
    setPendingShell([])
    setExpanded(false)
    setReasoning(false)
    notify("Contexto limpio. La conversación anterior sigue en /sessions.")
  }

  const setPermission = (next: PermissionMode) => {
    setMode(next)
    void backend
      .setMode(next)
      .catch((error: Error) => notify(error.message, "error"))
  }

  const runCommand = async (command: CommandInfo, args: string) => {
    switch (command.name) {
      case "help":
        return setDialog({ kind: "palette" })
      case "exit":
        return exit()
      case "clear":
        return clearContext()
      case "new":
        return startNew()
      case "sessions": {
        if (!args) return setDialog({ kind: "sessions" })
        const threads = await backend.threads()
        const found =
          threads[Number(args) - 1] ??
          threads.find((thread) => thread.id === args)
        if (!found) return notify("No encontré esa conversación.", "error")
        return openThread(found.id)
      }
      case "models":
        return args ? chooseModel(args) : setDialog({ kind: "models" })
      case "mode": {
        if (!args) {
          const next = MODES[(MODES.indexOf(mode) + 1) % MODES.length]!
          setPermission(next)
          return notify(`Modo: ${next}`)
        }
        if (!MODES.includes(args as PermissionMode))
          return notify("Los modos son manual, auto y plan.", "error")
        setPermission(args as PermissionMode)
        return notify(`Modo: ${args}`)
      }
      case "fallback":
        if (remote)
          return notify(
            "El respaldo de un servidor se elige allá (config.json)."
          )
        return setDialog({ kind: "fallback" })
      case "providers":
        return setDialog({ kind: "providers" })
      case "login":
        return setDialog({ kind: "login" })
      case "logout":
        await signOut()
        if (resolved && !resolved.direct) setResolved(null)
        return notify("Saliste de tu cuenta.")
      case "agents":
        return setDialog({ kind: "agents" })
      case "skills":
        return setDialog({ kind: "skills" })
      case "server":
        return setDialog({ kind: "server" })
      case "theme": {
        if (!args) return setDialog({ kind: "theme" })
        const choice = themeId(args)
        if (!choice)
          return notify(
            `No conozco el tema «${args}». /theme los muestra todos.`,
            "warning"
          )
        writeConfig({ theme: choice })
        setThemeChoice(choice)
        return notify(`Tema: ${choice}`)
      }
      case "sidebar": {
        const next = args === "on" ? true : args === "off" ? false : !sidebar
        setSidebar(next)
        writeConfig({ sidebar: next })
        return notify(next ? "Lateral abierto." : "Lateral cerrado.")
      }
      case "undo": {
        const undone = await backend.undo()
        if (!undone) return notify("No hay cambios para deshacer.")
        fileCache.current = null
        return setDialog({
          kind: "text",
          title: "Deshecho",
          text: [
            ...undone.changes,
            ...undone.notes.map((line) => `(${line})`)
          ].join("\n")
        })
      }
      case "doctor":
        return setDialog({
          kind: "text",
          title: "Revisión de la instalación",
          text: formatChecks(await runDoctor())
        })
      case "insights":
        if (!backend.store)
          return notify("Las estadísticas son de este equipo: mayo insights.")
        return setDialog({
          kind: "text",
          title: "Cómo has usado mayo",
          text: formatInsights(
            computeInsights(backend.store, { days: Number(args) || 30 })
          )
        })
      default:
        return setDialog({
          kind: "text",
          title: "Ayuda",
          text: helpText(extra)
        })
    }
  }

  const runBang = async (command: string) => {
    if (remote) {
      return notify(
        "En un servidor remoto, ! no corre allá: pídeselo al agente.",
        "warning"
      )
    }
    const id = uid("sh")
    setItems((all) => [
      ...all,
      { kind: "shell", id, run: { id, command }, pending: true }
    ])
    setScrollBack(0)
    const run = await runShell(command, backend.folder).catch(
      (error: Error): ShellRun => ({
        id,
        command,
        exitCode: null,
        output: error.message,
        timedOut: false,
        ms: 0
      })
    )
    fileCache.current = null
    setItems((all) =>
      all.map((item) =>
        item.id === id ? { kind: "shell", id, run, pending: false } : item
      )
    )
    setPendingShell((all) => [...all, run].slice(-5))
  }

  const submit = (text: string, composerMode: ComposerMode) => {
    const entry = composerMode === "shell" ? `!${text}` : text
    setHistory((all) => [...all.filter((item) => item !== entry), entry])
    pushHistory(backend.folder, entry)

    if (composerMode === "shell") return void runBang(text)
    const parsed = parseCommand(text, extra)
    if (busy) {
      if (parsed && !parsed.command.engine && parsed.command.busy === "run") {
        return void runCommand(parsed.command, parsed.args)
      }
      if (parsed) {
        return notify(
          `/${parsed.command.name} espera a que termine (esc lo detiene).`,
          "warning"
        )
      }
      // Encaminar: le llega al agente en el siguiente paso.
      void backend.steer(text).catch(() => undefined)
      return notify(`Encaminado: ${text}`)
    }
    if (parsed && !parsed.command.engine) {
      return void runCommand(parsed.command, parsed.args)
    }
    const unknown = unknownCommand(text, extra)
    if (unknown) {
      setInject({ text, nonce: Date.now() })
      return notify(
        `No existe /${unknown.name}.${unknown.suggestion ? ` ¿Quisiste decir /${unknown.suggestion}?` : " Mira ctrl+p."}`,
        "warning"
      )
    }
    fileCache.current = null
    const attachments = [
      remote ? "" : attachmentText(text, backend.folder),
      shellContext(pendingShell)
    ]
      .filter(Boolean)
      .join("\n\n")
    setPendingShell([])
    void turn({ text, attachments: attachments || undefined })
  }

  const stop = () => {
    abort.current?.abort()
    void backend.stop()
  }

  // --- Teclado ------------------------------------------------------------------

  const waiting = approvals.length > 0 || questions.length > 0

  useInput((input, key) => {
    if (key.ctrl && input === "c") {
      if (busy) return stop()
      if (dialog) return setDialog(null)
      if (Date.now() - lastCtrlC.current < 1500) return exit()
      lastCtrlC.current = Date.now()
      return notify("ctrl+c otra vez para salir.")
    }
    if (dialog) return
    if (key.escape && busy) return stop()
    if (key.escape && !waiting && pendingShell.length > 0) {
      setPendingShell([])
      return notify("Los comandos ya no van con tu próximo mensaje.")
    }

    if (key.ctrl) {
      const actions: Record<string, () => void> = {
        p: () => setDialog({ kind: "palette" }),
        t: () => setDialog({ kind: "models" }),
        // Solo llega como ctrl+m con teclado kitty; si no, es Enter.
        m: () => setDialog({ kind: "models" }),
        l: () => void clearContext(),
        n: () => {
          if (busy) return notify("Espera a que termine (esc lo detiene).")
          void startNew()
        },
        s: () => setDialog({ kind: "sessions" }),
        g: () => setDialog({ kind: "providers" }),
        b: () => {
          writeConfig({ sidebar: !sidebar })
          setSidebar(!sidebar)
        },
        o: () => setExpanded((open) => !open),
        r: () => setReasoning((open) => !open)
      }
      const action = actions[input]
      if (action) return action()
    }
    if (key.shift && key.tab) {
      const next = MODES[(MODES.indexOf(mode) + 1) % MODES.length]!
      return setPermission(next)
    }
    const page = Math.max(3, scroll.current.viewport - 2)
    if (key.pageUp)
      return setScrollBack((at) => Math.min(scroll.current.max, at + page))
    if (key.pageDown) return setScrollBack((at) => Math.max(0, at - page))
  })

  // La rueda del mouse mueve la conversación (las listas de los diálogos la
  // toman ellas mismas); así no llega al input como flechas.
  useMouseCapture()
  useWheel((direction) => {
    const step = 3
    setScrollBack((at) =>
      direction === "up"
        ? Math.min(scroll.current.max, at + step)
        : Math.max(0, at - step)
    )
  }, !dialog)

  // --- Dibujo -------------------------------------------------------------------

  const question = questions[0]
  const modelName =
    resolved?.modelId ??
    remoteModel?.slice(remoteModel.indexOf(":") + 1) ??
    null
  const source = resolved?.source ?? remoteModel?.split(":")[0] ?? null
  const provider = source ? (findProvider(source)?.name ?? source) : null
  const via = remote
    ? `en ${backend.label}`
    : resolved && !resolved.direct
      ? "por tu cuenta"
      : null
  const title = info?.title ?? ""
  // La ventana de contexto sale de la caché de /models (0 si no se sabe).
  const contextWindow = useMemo(() => {
    const id = resolved?.id ?? remoteModel
    return (id ? cachedModel(id)?.contextLength : 0) ?? 0
  }, [resolved, remoteModel])
  const todo = useMemo(() => {
    const all = [
      ...items.map((item) => (item.kind === "message" ? item.message : null)),
      live
    ]
    for (const message of all.reverse()) {
      const part = message?.parts.findLast((item) => item.type === "data-todo")
      if (part && "data" in part)
        return (part.data as { items: { text: string; status: string }[] })
          .items
    }
    return []
  }, [items, live])

  const meta = (
    <MetaRow
      profile={info?.profile ?? "codigo"}
      model={modelName}
      provider={provider ? `${provider}${via ? ` · ${via}` : ""}` : null}
      mode={mode}
      metrics={metricParts(metrics, contextWindow)}
    />
  )
  const composer = (
    <Composer
      active={
        !dialog && !waiting && (homeFocus === "composer" || items.length > 0)
      }
      busy={busy}
      history={history}
      sources={sources}
      onSubmit={submit}
      meta={meta}
      inject={inject}
      maxLines={Math.max(3, Math.floor(height / 3))}
    />
  )

  const prompt = approvals[0] ? (
    <ApprovalPrompt
      key={approvals[0].approvalId}
      approval={approvals[0]}
      onAnswer={onApproval}
    />
  ) : question?.tool === "clarify" ? (
    <ClarifyPrompt
      key={question.toolCallId}
      question={question}
      onAnswer={onQuestion}
    />
  ) : question?.tool === "plan_exit" ? (
    <PlanPrompt
      key={question.toolCallId}
      question={question}
      onAnswer={onQuestion}
      maxLines={Math.max(6, height - 16)}
    />
  ) : null

  const home = items.length === 0 && !live && !busy
  const wide = cols >= 120 && sidebar && !home

  return (
    <ThemeContext.Provider value={theme}>
      <Box
        width={cols}
        height={height}
        flexDirection="column"
        backgroundColor={theme.bg}
      >
        {home ? (
          <Box
            flexGrow={1}
            flexDirection="column"
            alignItems="center"
            justifyContent="center"
            paddingX={2}
          >
            <Box
              width={Math.min(76, cols - 4)}
              flexDirection="column"
            >
              <Box marginBottom={1}>
                <Brand />
              </Box>
              {composer}
              {!hasModel && !remote && (
                <ConnectCard
                  active={!dialog && homeFocus === "card"}
                  locals={locals}
                  onLogin={() => setDialog({ kind: "login" })}
                  onProviders={() => setDialog({ kind: "providers" })}
                  onLocal={(id) => void chooseModel(id)}
                  onSkip={() => setHomeFocus("composer")}
                />
              )}
            </Box>
          </Box>
        ) : (
          <>
            <Header
              folder={backend.folder}
              remote={remote ? backend.label : undefined}
              title={wide ? "" : title}
              width={cols}
            />
            <Box
              flexGrow={1}
              flexDirection="row"
              paddingX={1}
              marginTop={1}
            >
              <Box
                flexGrow={1}
                flexDirection="column"
              >
                <Transcript
                  items={items}
                  live={live}
                  options={{ expanded, reasoning }}
                  scrollBack={scrollBack}
                  onMeasure={(max, viewport) => {
                    scroll.current = { max, viewport }
                  }}
                />
              </Box>
              {wide && (
                <Box marginLeft={1}>
                  <Sidebar
                    title={title}
                    folder={remote ? backend.label : backend.folder}
                    model={modelName}
                    provider={provider}
                    via={via}
                    mode={mode}
                    metrics={metrics}
                    window={contextWindow}
                    todo={todo}
                    shell={pendingShell}
                  />
                </Box>
              )}
            </Box>
            <Box
              flexDirection="column"
              flexShrink={0}
              paddingX={1}
              marginTop={1}
              width={wide ? cols - SIDEBAR_WIDTH - 1 : cols}
            >
              {busy && !waiting && (
                <Box paddingX={1}>
                  <Text>
                    <Spinner color={theme.fg} />
                    <Text color={theme.muted}>
                      {" "}
                      {status ?? "May-O está en ello…"}
                    </Text>
                    <Elapsed since={startedAt} />
                  </Text>
                </Box>
              )}
              {prompt ?? composer}
            </Box>
          </>
        )}
        <Footer
          busy={busy}
          version={__MAYO_VERSION__}
        />
        <Toasts toasts={toasts} />
        {dialog?.kind === "models" && (
          <ModelsDialog
            current={resolved?.id ?? remoteModel}
            load={(refresh) => backend.catalog(refresh)}
            onChoose={(id) => void chooseModel(id)}
            onConnect={() => setDialog({ kind: "providers" })}
            onClose={() => setDialog(null)}
          />
        )}
        {dialog?.kind === "fallback" && (
          <ModelsDialog
            current={resolved?.id ?? null}
            chain={fallbacks}
            load={(refresh) => backend.catalog(refresh)}
            onChoose={(id) => {
              const next = fallbacks.includes(id)
                ? fallbacks.filter((item) => item !== id)
                : [...fallbacks, id].slice(0, 5)
              writeConfig({
                fallbackModels: next.length ? next : undefined,
                fallbackModel: undefined
              })
              setFallbacks(next)
            }}
            onConnect={() => setDialog({ kind: "providers" })}
            onClose={() => setDialog(null)}
          />
        )}
        {dialog?.kind === "providers" && (
          <ProvidersDialog
            notify={(text, tone) => notify(text, tone)}
            onLogin={() => setDialog({ kind: "login" })}
            onConnected={(message) => {
              if (message) notify(message, "success")
              setDialog({ kind: "models" })
            }}
            onClose={() => setDialog(null)}
          />
        )}
        {dialog?.kind === "login" && (
          <LoginDialog
            onDone={(email) => {
              notify(email ? `Entraste como ${email}.` : "Entraste.", "success")
              setDialog({ kind: "models" })
            }}
            onClose={() => setDialog(null)}
          />
        )}
        {dialog?.kind === "sessions" && (
          <SessionsDialog
            load={() => backend.threads()}
            current={threadId}
            onOpen={(id) => void openThread(id)}
            onNew={() => void startNew()}
            onClose={() => setDialog(null)}
          />
        )}
        {dialog?.kind === "palette" && (
          <PaletteDialog
            extra={extra}
            onClose={() => setDialog(null)}
            onRun={(command) => {
              setDialog(null)
              if (command.args || command.engine) {
                setHomeFocus("composer")
                return setInject({
                  text: `/${command.name} `,
                  nonce: Date.now()
                })
              }
              void runCommand(command, "")
            }}
          />
        )}
        {dialog?.kind === "agents" && (
          <AgentsDialog
            agents={agents}
            onClose={() => setDialog(null)}
            onPick={(name) => {
              setDialog(null)
              setHomeFocus("composer")
              setInject({ text: `@${name} `, nonce: Date.now() })
            }}
          />
        )}
        {dialog?.kind === "skills" && (
          <SkillsDialog
            extra={extra}
            onClose={() => setDialog(null)}
            onPick={(name) => {
              setDialog(null)
              setHomeFocus("composer")
              setInject({ text: `/${name} `, nonce: Date.now() })
            }}
          />
        )}
        {dialog?.kind === "server" && (
          <ServerDialog
            admin={backend.admin()}
            actions={
              remote
                ? {}
                : {
                    start: startServeInBackground,
                    backup: () => backup(),
                    fix: fixInstall
                  }
            }
            notify={(text, tone) => notify(text, tone)}
            onClose={() => setDialog(null)}
          />
        )}
        {dialog?.kind === "theme" && (
          <ThemeDialog
            current={themeId(themeChoice) ?? "mayo"}
            onPreview={setThemePreview}
            onChoose={(id) => {
              writeConfig({ theme: id })
              setThemeChoice(id)
              setThemePreview(null)
              setDialog(null)
              notify(`Tema: ${id}`, "success")
            }}
            onClose={() => {
              setThemePreview(null)
              setDialog(null)
            }}
          />
        )}
        {dialog?.kind === "text" && (
          <TextDialog
            title={dialog.title}
            text={dialog.text}
            onClose={() => setDialog(null)}
          />
        )}
      </Box>
    </ThemeContext.Provider>
  )
}

/** Los segundos que lleva el turno. */
function Elapsed({ since }: { since: number }) {
  const theme = useTheme()
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const seconds = Math.max(0, Math.round((now - since) / 1000))
  return (
    <Text color={theme.faint}>
      {"  "}
      {seconds} s · esc detiene
    </Text>
  )
}

/** Sin modelo: cómo conectarse. Nunca obliga; tab vuelve a escribir. */
function ConnectCard({
  active,
  locals,
  onLogin,
  onProviders,
  onLocal,
  onSkip
}: {
  active: boolean
  locals: Awaited<ReturnType<typeof detectLocal>>
  onLogin: () => void
  onProviders: () => void
  onLocal: (id: string) => void
  onSkip: () => void
}) {
  const theme = useTheme()
  useInput(
    (_input, key) => {
      if (key.tab || key.escape) onSkip()
    },
    { isActive: active }
  )
  return (
    <Box
      marginTop={1}
      flexDirection="column"
    >
      <Box marginBottom={1}>
        <Text>
          <Text
            bold
            color={theme.fg}
          >
            Conecta un modelo para empezar
          </Text>
          <Text color={theme.faint}> · tab para escribir igual</Text>
        </Text>
      </Box>
      <Select
        searchable={false}
        active={active}
        height={8}
        items={[
          {
            key: "login",
            title: "Entrar con May-O en el navegador",
            description: "modelos gratis y las claves de tu cuenta",
            tag: "recomendado",
            tagTone: "success",
            value: "login"
          },
          {
            key: "providers",
            title: "Conectar un proveedor",
            description: "OpenRouter, Anthropic, OpenAI, Google… con tu clave",
            value: "providers"
          },
          ...locals.map((found) => ({
            key: `local:${found.provider.id}`,
            title: `Usar ${found.provider.name}`,
            description: `${found.models.length} modelo${found.models.length === 1 ? "" : "s"} en tu equipo`,
            tag: "local",
            value: `${found.provider.id}:${found.models[0]}`
          }))
        ]}
        onSelect={(chosen) =>
          chosen.value === "login"
            ? onLogin()
            : chosen.value === "providers"
              ? onProviders()
              : onLocal(chosen.value)
        }
      />
    </Box>
  )
}
