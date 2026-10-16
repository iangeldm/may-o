import type { UIMessage } from "ai"
import { Box, Static, Text, useApp, useInput } from "ink"
import { stat } from "node:fs/promises"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  computeInsights,
  formatInsights,
  previewUndo,
  sendToRecycleBin,
  undoLast
} from "@may-o/agent"
import type { AgentEvent } from "@may-o/agent/protocol"
import {
  customCommands,
  helpText,
  isEngineCommand,
  parseCommand
} from "../commands"
import { type CliConfig, type PermissionMode, writeConfig } from "../config"
import { formatChecks, runDoctor } from "../doctor"
import { attachmentText, listFiles } from "../mentions"
import { type ResolvedModel, resolveModel } from "../models"
import {
  type CliSession,
  allowAlways,
  newThread,
  readMessages,
  threadsIn
} from "../session"
import {
  type PendingApproval,
  type PendingQuestion,
  answerApproval,
  answerPlan,
  answerTool,
  checkpointDir,
  runTurn
} from "../turn"
import { Composer } from "./composer"
import { MessageView } from "./message-view"
import { ApprovalPrompt, ClarifyPrompt, PlanPrompt } from "./prompts"

/*
 * La TUI de `mayo`: la conversación arriba (lo terminado queda fijo en la
 * terminal con <Static>), la respuesta que se escribe, lo que el agente
 * espera de ti y el cuadro para escribir. Una barra abajo dice modelo, modo
 * y carpeta.
 */

interface Props {
  session: CliSession
  resolved: ResolvedModel
  config: CliConfig
  initialPrompt?: string
}

/** Lo que va quedando en la pantalla: mensajes y avisos de la terminal. */
type Item =
  | { kind: "message"; id: string; message: UIMessage }
  | { kind: "notice"; id: string; text: string; tone?: "error" | "info" }

let noticeId = 0
const notice = (text: string, tone?: "error" | "info"): Item => ({
  kind: "notice",
  id: `n${noticeId++}`,
  text,
  tone
})

export function App({
  session: initialSession,
  resolved: initialModel,
  config,
  initialPrompt
}: Props) {
  const { exit } = useApp()
  const [session, setSession] = useState(initialSession)
  const [resolved, setResolved] = useState(initialModel)
  const [mode, setMode] = useState<PermissionMode>(
    initialSession.store.thread(initialSession.threadId)?.permissionMode ??
      "manual"
  )
  const [items, setItems] = useState<Item[]>(() =>
    readMessages(initialSession).map((message) => ({
      kind: "message",
      id: message.id,
      message
    }))
  )
  const [live, setLive] = useState<UIMessage | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [approvals, setApprovals] = useState<PendingApproval[]>([])
  const [questions, setQuestions] = useState<PendingQuestion[]>([])
  const [history, setHistory] = useState<string[]>([])
  const [tokens, setTokens] = useState(0)
  const abort = useRef<AbortController | null>(null)
  const lastCtrlC = useRef(0)
  const fileCache = useRef<string[] | null>(null)

  const files = useCallback(
    () => (fileCache.current ??= listFiles(session.folder)),
    [session.folder]
  )
  const custom = useMemo(
    () => customCommands(session.store.dataDir, session.folder),
    [session.store.dataDir, session.folder]
  )
  const say = (text: string, tone?: "error" | "info") =>
    setItems((all) => [...all, notice(text, tone)])

  /** Un turno (con texto) o seguir tras responder permisos o preguntas (sin texto). */
  const turn = async (text?: string, attachments?: string) => {
    setBusy(true)
    setStatus(null)
    const controller = new AbortController()
    abort.current = controller
    if (text !== undefined) {
      // La pregunta queda fija de inmediato.
      setItems((all) => [
        ...all,
        {
          kind: "message",
          id: `q${Date.now()}`,
          message: { id: "q", role: "user", parts: [{ type: "text", text }] }
        }
      ])
    }
    const outcome = await runTurn({
      session,
      resolved,
      config,
      text,
      attachments,
      interactive: true,
      abortSignal: controller.signal,
      onMessage: (message) => setLive(message),
      onEvent: (event: AgentEvent) => {
        if (event.type === "session.status" && event.status === "retry") {
          setStatus(
            `reintentando (${event.attempt ?? ""})… ${event.detail ?? ""}`
          )
        }
        if (event.type === "model.fallback")
          setStatus(`siguió con ${event.to}: ${event.reason}`)
      }
    }).catch((error: Error) => ({
      message: null,
      approvals: [],
      questions: [],
      error: error.message,
      usage: null
    }))
    abort.current = null
    setTokens((total) => total + (outcome.usage?.totalTokens ?? 0))
    if (outcome.approvals.length > 0 || outcome.questions.length > 0) {
      // Queda viva hasta que respondas.
      setLive(outcome.message)
      setApprovals(outcome.approvals)
      setQuestions(outcome.questions)
    } else {
      setLive(null)
      if (outcome.message) {
        const done = outcome.message
        setItems((all) => [
          ...all,
          { kind: "message", id: `${done.id}-${Date.now()}`, message: done }
        ])
      }
    }
    if (outcome.error) say(outcome.error, "error")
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
    if (nextApprovals.length === 0 && nextQuestions.length === 0) void turn()
  }

  const onApproval = (answer: "yes" | "always" | "no") => {
    const [current, ...rest] = approvals
    if (answer === "always") {
      const result = allowAlways(session.store, current.tool, current.input)
      say(
        "error" in result
          ? result.error
          : `Desde ahora «${result.prefix}…» corre sin preguntar.`,
        "info"
      )
    }
    answerApproval(session, current.approvalId, answer !== "no")
    continueIfReady(rest, questions)
  }

  const onQuestion = (output: unknown) => {
    const [current, ...rest] = questions
    if (current.tool === "plan_exit") {
      const changed = answerPlan(session, current.toolCallId, output as never)
      if (changed) setMode(changed)
    } else {
      answerTool(session, current.toolCallId, output)
    }
    continueIfReady(approvals, rest)
  }

  const runCommand = async (name: string, args: string) => {
    switch (name) {
      case "help":
        return say(helpText(custom))
      case "exit":
        return exit()
      case "new": {
        const threadId = newThread(session.store, session.folder, mode)
        setSession({ ...session, threadId })
        // <Static> solo agrega: lo anterior queda arriba en la terminal.
        setItems((all) => [...all, notice("── Conversación nueva ──", "info")])
        return
      }
      case "sessions": {
        const threads = threadsIn(session.store, session.folder).slice(0, 15)
        if (threads.length === 0)
          return say("No hay conversaciones en esta carpeta.")
        return say(
          threads
            .map(
              (thread, index) =>
                `${String(index + 1).padStart(2)}. ${thread.title}  (${thread.updatedAt.slice(0, 16).replace("T", " ")})${thread.id === session.threadId ? "  ← esta" : ""}`
            )
            .join("\n") + "\n\n/resume <n> para seguir una."
        )
      }
      case "resume": {
        const threads = threadsIn(session.store, session.folder)
        const thread = threads[Number(args) - 1] ?? session.store.thread(args)
        if (!thread)
          return say("No encontré esa conversación (mira /sessions).", "error")
        const next = { ...session, threadId: thread.id }
        setSession(next)
        setMode(thread.permissionMode)
        setItems((all) => [
          ...all,
          notice(`── Sigues en «${thread.title}» ──`, "info"),
          ...readMessages(next).map((message): Item => ({
            kind: "message",
            id: `${message.id}-${Date.now()}`,
            message
          }))
        ])
        return
      }
      case "model": {
        if (!args) return say(`Modelo: ${resolved.id}`)
        const next = await resolveModel(args, config)
        if ("error" in next) return say(next.error, "error")
        setResolved(next)
        writeConfig({ model: args })
        return say(`Modelo: ${args}`, "info")
      }
      case "mode": {
        if (!args)
          return say(
            `Modo: ${mode} (manual pregunta antes de cambiar; auto solo lo peligroso; plan solo investiga y propone)`
          )
        if (args !== "manual" && args !== "auto" && args !== "plan") {
          return say("Los modos son manual, auto y plan.", "error")
        }
        session.store.updateThread(session.threadId, { permissionMode: args })
        setMode(args)
        return say(`Modo: ${args}`, "info")
      }
      case "undo": {
        const dir = checkpointDir(session)
        const preview = await previewUndo(dir)
        if (!preview) return say("No hay cambios para deshacer.")
        const undone = await undoLast(dir, async (target) => {
          const info = await stat(target)
          await sendToRecycleBin(target, info.isDirectory())
        })
        fileCache.current = null
        return say(
          [
            "Deshecho:",
            ...(undone?.changes ?? []).map((line) => `  ${line}`),
            ...(undone?.notes ?? []).map((line) => `  (${line})`)
          ].join("\n"),
          "info"
        )
      }
      case "doctor":
        return say(formatChecks(await runDoctor()))
      case "insights": {
        const days = Number(args) || 30
        return say(
          formatInsights(computeInsights(session.store, { days })),
          "info"
        )
      }
    }
  }

  const submit = (text: string) => {
    setHistory((all) =>
      [...all.filter((item) => item !== text), text].slice(-100)
    )
    if (busy) {
      // Encaminar: le llega al agente en el siguiente paso.
      session.store.pushSteer(session.threadId, text)
      say(`→ encaminado: ${text}`, "info")
      return
    }
    const command = parseCommand(text)
    if (command && !isEngineCommand(command.name)) {
      void runCommand(command.name, command.args)
      return
    }
    fileCache.current = null
    const attachments = attachmentText(text, session.folder)
    void turn(text, attachments || undefined)
  }

  useInput((input, key) => {
    if (key.escape && busy) abort.current?.abort()
    if (key.ctrl && input === "c") {
      if (busy) {
        abort.current?.abort()
        return
      }
      if (Date.now() - lastCtrlC.current < 1500) exit()
      lastCtrlC.current = Date.now()
      say("Ctrl+C otra vez para salir.")
    }
  })

  useEffect(() => {
    if (initialPrompt) submit(initialPrompt)
    // Solo al abrir.
  }, [])

  const waiting = approvals.length > 0 || questions.length > 0
  const question = questions[0]

  return (
    <Box flexDirection="column">
      <Static
        items={[{ kind: "notice", id: "header", text: "" } as Item, ...items]}
      >
        {(item) =>
          item.id === "header" ? (
            <Box
              key="header"
              flexDirection="column"
            >
              <Text>
                <Text
                  color="cyan"
                  bold
                >
                  mayo
                </Text>
                <Text dimColor> · {__MAYO_VERSION__} · /help</Text>
              </Text>
            </Box>
          ) : item.kind === "message" ? (
            <MessageView
              key={item.id}
              message={item.message}
            />
          ) : (
            <Box
              key={item.id}
              marginTop={1}
            >
              <Text
                color={
                  item.tone === "error"
                    ? "red"
                    : item.tone === "info"
                      ? "cyan"
                      : undefined
                }
                dimColor={!item.tone}
              >
                {item.text}
              </Text>
            </Box>
          )
        }
      </Static>
      {live && <MessageView message={live} />}
      {busy && !waiting && (
        <Box marginTop={1}>
          <Text color="yellow">{status ?? "trabajando…"}</Text>
          <Text dimColor> (Esc detiene)</Text>
        </Box>
      )}
      {approvals[0] && (
        <ApprovalPrompt
          key={approvals[0].approvalId}
          approval={approvals[0]}
          onAnswer={onApproval}
        />
      )}
      {!approvals[0] && question?.tool === "clarify" && (
        <ClarifyPrompt
          key={question.toolCallId}
          question={question}
          onAnswer={onQuestion}
        />
      )}
      {!approvals[0] && question?.tool === "plan_exit" && (
        <PlanPrompt
          key={question.toolCallId}
          question={question}
          onAnswer={onQuestion}
        />
      )}
      <Box marginTop={1}>
        <Composer
          active={!waiting}
          busy={busy}
          files={files}
          history={history}
          custom={custom}
          onSubmit={submit}
        />
      </Box>
      <Text dimColor>
        {"  "}
        {resolved.id} ·{" "}
        <Text
          color={
            mode === "auto" ? "yellow" : mode === "plan" ? "magenta" : undefined
          }
        >
          {mode}
        </Text>{" "}
        · {session.folder}
        {tokens > 0 ? ` · ${tokens.toLocaleString("es-CO")} tokens` : ""}
      </Text>
    </Box>
  )
}
