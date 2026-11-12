import { Chat } from "@ai-sdk/react"
import {
  DefaultChatTransport,
  type DynamicToolUIPart,
  type ToolUIPart,
  getToolOrDynamicToolName,
  isToolUIPart,
  lastAssistantMessageIsCompleteWithApprovalResponses,
  lastAssistantMessageIsCompleteWithToolCalls
} from "ai"
import { trackMicrophone } from "@/components/orb"
import { SITE } from "@/config/site"
import type { ChatMessage } from "@/features/chat"
import type {
  AssistantCommand,
  AssistantHudState,
  AssistantPhase,
  AssistantToolStep
} from "@/features/desktop"
import { describeToolCall } from "@/features/tools"
import {
  type Speaker,
  changeSpeechRate,
  createSpeaker,
  micConstraints,
  stopSpeaking
} from "@/features/voice"
import { VOICE_THREAD_ID, describeWorkTool } from "@/features/work"
import { clearVoiceThread } from "@/features/work/actions/clear-voice-thread"
import { getRecentActivity } from "@/features/work/actions/get-recent-activity"
import { messageText } from "@/libs/ai/messages"
import type { ModelInfo } from "@/libs/ai/models"
import { transcribeLocally } from "@/libs/audio/local-stt"
import { SAMPLE_RATE } from "@/libs/audio/wav"
import { getRoutines } from "../actions/get-routines"
import { type AssistantEngine, startAssistantEngine } from "./assistant-engine"
import { runDesktopTool, runReadyDesktopCalls } from "./client-tools"
import {
  type LocalCommand,
  isCancel,
  isDangling,
  isUnclear,
  parseConfirmation,
  parseLocalCommand
} from "./commands"
import { approvedPart, awaitsDesktopRun } from "./desktop-approval"
import { desktopToolLabel, isDesktopToolName } from "./desktop-tools"
import { playEarcon } from "./earcon"
import { type Routine, matchRoutine } from "./routines"
import { spokenText } from "./spoken-answer"
import { isRetryable, spokenError } from "./spoken-error"
import { buildVocabulary } from "./stt-vocabulary"
import { type TurnClock, type TurnSource, createTurnClock } from "./turn-clock"
import { dictationText, isDictationEnd } from "./voice-modes"
import { matchWakePhrase, stripWakeWord, wakeThreshold } from "./wake-phrase"

/*
 * El asistente de voz completo, sin React (la ventana escondida lo crea una
 * vez): abre el micrófono, oye la palabra de activación, corta tu frase, la
 * transcribe con whisper local, corre una rutina o pregunta en /api/chat
 * (modo voz, con las herramientas del computador), lee la respuesta mientras
 * llega y se queda escuchando unos segundos por si sigues. Cada cambio lo
 * cuenta en `state` (el HUD y la bandeja lo dibujan).
 */

type ToolPart = ToolUIPart | DynamicToolUIPart

export interface AssistantConfig {
  model: ModelInfo
  /** El modelo de la cuenta, si es otro: se prueba cuando `model` falla. */
  fallbackModel: ModelInfo | null
  wakeWord: boolean
  sensitivity: number
  /** El detector ligero de «Mayo» antes de whisper (si su modelo está). */
  wakeModel: boolean
  micId: string
  language: string
  voiceId: string
  /** Carpeta de trabajo del agente por voz ("" = la carpeta personal). */
  workspace: string
  /** Cómo se limpia el micrófono (eco, ruido, volumen): si cambia, se reabre. */
  micProcessing: string
  /** Los sonidos cortos al despertar, entender y fallar. */
  earcons: boolean
  /** Tras despertar, cuánto espera a que hables. */
  listenMs: number
  /** Tras responder, cuánto sigue escuchando sin la palabra (0 = nada). */
  followUpMs: number
  /** Nombres que whisper debe escribir bien (apps instaladas, tus palabras). */
  vocabulary: { apps: string[]; words: string[] }
}

interface ControllerEvents {
  onState: (state: AssistantHudState) => void
  /** Un turno terminó (para Pulso). */
  onTurn: (clock: TurnClock, chatId: string) => void
}

// La respuesta que se está leyendo: desde qué letra y hasta cuál ya se entregó.
interface Reading {
  id: string
  speaker: Speaker
  from: number
  until: number
  finished: boolean
}

const EMPTY: AssistantHudState = {
  phase: "off",
  heard: "",
  answer: "",
  tools: [],
  timings: {}
}

const MIC_ERRORS: Record<string, string> = {
  NotAllowedError: "No hay permiso para usar el micrófono.",
  NotFoundError: "No encontramos un micrófono conectado.",
  OverconstrainedError: "El micrófono elegido no está conectado.",
  NotReadableError: "Otra aplicación está usando el micrófono."
}

// Lo que se le pide para el resumen del día.
// «¿Qué estaba haciendo?»: lo último de Work va debajo.
const RECAP_PROMPT =
  "Me pregunto qué estaba haciendo. Con esto que ves de Work, dímelo en una o dos frases (lo más reciente primero) y ofréceme seguir donde quedé. No inventes nada que no esté abajo."

const BRIEFING_PROMPT =
  "Dame mi resumen del día en voz: saluda según la hora, dime la fecha, el estado del equipo (batería, memoria) y, si tienes conectores de calendario o correo, mis próximos eventos y correos importantes. Máximo seis frases."

export class AssistantController {
  state: AssistantHudState = EMPTY
  private config: AssistantConfig
  private events: ControllerEvents
  private chat: Chat<ChatMessage>
  private unsubscribe: () => void = () => {}
  private engine: AssistantEngine | null = null
  private stream: MediaStream | null = null
  private untrackMic: () => void = () => {}
  // El micrófono está abierto solo para este turno (atajo, sin la palabra).
  private manual = false
  private opening: Promise<boolean> | null = null
  private clock: TurnClock | null = null
  private reading: Reading | null = null
  private routines: Routine[] = []
  private routinesLoading: Promise<void> = Promise.resolve()
  private confirming: { approvalId: string; part: ToolPart } | null = null
  // Las acciones del computador que ya se ejecutaron (o rechazaron).
  private startedCalls = new Set<string>()
  // Modo dictado: lo que dices se escribe en la ventana del frente.
  private dictation: { typed: string } | null = null
  // Una pregunta del agente (clarify): se hace en voz alta, de a una.
  private clarifying: {
    toolCallId: string
    questions: ClarifyQuestion[]
    answers: Record<string, string>
  } | null = null
  // Ya avisó en este turno que el proveedor está ocupado.
  private warnedRetry = false
  // Las frases que pueden traer «Mayo» se revisan de a una, en orden.
  private candidates: Promise<void> = Promise.resolve()
  /*
   * Despertó con solo el nombre: si ya dijiste el pedido mientras se
   * transcribía «Mayo» (llegó como candidata), ese es el pedido.
   */
  private awaitingCommandSince: number | null = null
  private lastTurnAt = 0
  private disposed = false
  // Lo último que dijo (para «repite»).
  private lastSpoken = ""
  // Lo que dijiste quedó colgando («abre la carpeta de…»): espera a que sigas.
  private held: { audio: Float32Array; text: string } | null = null
  // Lo llamaste tú (nombre o atajo): si no se entendió, pregunta una vez.
  private canAskAgain = false
  private fillerTimer: ReturnType<typeof setTimeout> | undefined
  // Ya se probó con el modelo de respaldo en este turno.
  private retried = false

  constructor(config: AssistantConfig, events: ControllerEvents) {
    this.config = config
    this.events = events
    this.chat = this.createChat()
  }

  // --- Ciclo de vida ---------------------------------------------------------

  /** Cambió un ajuste (micrófono, voz, idioma, modelo, la palabra…). */
  configure(next: AssistantConfig) {
    const previous = this.config
    this.config = next
    const micChanged =
      previous.micId !== next.micId ||
      previous.micProcessing !== next.micProcessing ||
      previous.wakeModel !== next.wakeModel
    this.engine?.setWakeThreshold(wakeThreshold(next.sensitivity))
    if (micChanged && this.stream) {
      void this.closeEar().then(() => this.syncEar())
      return
    }
    if (previous.wakeWord !== next.wakeWord) void this.syncEar()
  }

  /** Abre el oído si la palabra está encendida (o lo cierra si no). */
  async syncEar() {
    if (this.config.wakeWord) {
      if (await this.openEar()) {
        if (this.isIdle()) {
          this.engine?.setMode("wake")
          this.setPhase("armed")
        }
      }
    } else if (!this.manual && this.isIdle()) {
      await this.closeEar()
      this.setPhase("off")
    }
  }

  dispose() {
    this.disposed = true
    this.stopReading()
    this.unsubscribe()
    void this.closeEar()
  }

  /** Lo que pide el proceso principal (atajo, bandeja, recordatorios, resumen). */
  async command(value: AssistantCommand) {
    if (value.type === "wake") {
      this.manual = !this.config.wakeWord
      if (await this.openEar()) {
        this.wake(value.source === "hotkey" ? "hotkey" : "wake")
      }
    }
    if (value.type === "sleep") {
      this.interrupt()
      this.clock?.cancelled()
      this.finishTurn()
      void this.sleep()
    }
    if (value.type === "say") {
      this.setPhase("speaking", { answer: value.text, heard: "", tools: [] })
      await this.speak(value.text)
      void this.sleep()
    }
    if (value.type === "reset") this.resetConversation()
    if (value.type === "briefing") {
      this.clock = createTurnClock("briefing")
      void this.send(BRIEFING_PROMPT, "")
    }
    // Una rutina que corre sola (al desbloquear, en su franja de horas).
    if (value.type === "routine") {
      const routines = await getRoutines().catch(() => [])
      const routine = routines.find(
        (item) => item.id === value.id && item.enabled
      )
      if (!routine || !this.isIdle()) return
      this.routines = routines
      this.clock = createTurnClock("routine")
      await this.runRoutine(routine)
    }
  }

  // --- El oído ---------------------------------------------------------------

  private async openEar(): Promise<boolean> {
    if (this.engine) return true
    this.opening ??= this.startEar().finally(() => {
      this.opening = null
    })
    return this.opening
  }

  private async startEar(): Promise<boolean> {
    try {
      const { micId } = this.config
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          ...micConstraints(),
          deviceId: micId ? { exact: micId } : undefined
        }
      })
      const [track] = this.stream.getAudioTracks()
      this.untrackMic = trackMicrophone(track)
      this.engine = await startAssistantEngine(
        track,
        {
          onCandidate: (audio, endedAt) =>
            void this.onCandidate(audio, endedAt),
          onSpeechStart: () => this.patch({ heard: "…" }),
          onPhrase: (audio, endedAt) => void this.onPhrase(audio, endedAt),
          onNoSpeech: () => this.onNoSpeech()
        },
        {
          wakeModel: this.config.wakeModel,
          wakeThreshold: wakeThreshold(this.config.sensitivity)
        }
      )
      if (this.disposed) await this.closeEar()
      return Boolean(this.engine)
    } catch (error) {
      await this.closeEar()
      const name = error instanceof Error ? error.name : ""
      this.setPhase("error", {
        error: MIC_ERRORS[name] ?? "No pude abrir el micrófono."
      })
      return false
    }
  }

  private async closeEar() {
    this.engine?.stop()
    this.engine = null
    this.untrackMic()
    this.untrackMic = () => {}
    this.stream?.getTracks().forEach((track) => track.stop())
    this.stream = null
  }

  // --- Un turno ----------------------------------------------------------------

  private wake(source: TurnSource) {
    // Interrumpir: la palabra corta lo que esté diciendo o pensando.
    this.interrupt()
    // Mucho rato sin hablarle: otra conversación.
    if (
      this.lastTurnAt &&
      Date.now() - this.lastTurnAt > SITE.assistant.sessionIdleMs
    ) {
      this.unsubscribe()
      this.chat = this.createChat()
      this.lastTurnAt = 0
    }
    this.finishTurn()
    this.awaitingCommandSince = null
    this.held = null
    this.canAskAgain = true
    this.clock = createTurnClock(source)
    // Las rutinas pueden haber cambiado en otra ventana.
    this.routinesLoading = getRoutines()
      .then((routines) => {
        this.routines = routines
      })
      .catch(() => {})
    this.earcon("wake")
    this.listen(this.config.listenMs, {
      heard: "",
      answer: "",
      tools: [],
      timings: {},
      error: undefined
    })
  }

  /** Una frase oída mientras espera su nombre (se revisan de a una). */
  private onCandidate(audio: Float32Array, endedAt: number) {
    this.candidates = this.candidates
      .then(() => this.checkCandidate(audio, endedAt))
      .catch(() => {})
  }

  /**
   * Si empezó llamándolo, despierta; si además pidió algo («Mayo, abre
   * Spotify»), lo hace sin esperar otra frase. Para ir rápido solo se
   * transcribe el principio con el modelo ligero; el pedido completo se
   * transcribe de nuevo con el preciso.
   */
  private async checkCandidate(audio: Float32Array, endedAt: number) {
    const since = this.awaitingCommandSince
    if (since !== null && endedAt > since && this.state.phase === "listening") {
      this.awaitingCommandSince = null
      return this.onPhrase(audio, endedAt)
    }
    // Ruido de fondo acumulado: lo que se dijo hace rato ya no despierta.
    if (performance.now() - endedAt > SITE.assistant.staleCandidateMs) return

    const head = audio.subarray(
      0,
      (SITE.assistant.wakeHeadMs * SAMPLE_RATE) / 1000
    )
    let heard = ""
    try {
      heard = await transcribeLocally(head, this.config.language, {
        prompt: false,
        purpose: "wake"
      })
    } catch {
      return
    }
    const match = matchWakePhrase(heard, this.config.sensitivity)
    if (!match) return
    const more = audio.length > head.length || Boolean(match.rest)
    this.wake("wake")
    if (!more) {
      this.awaitingCommandSince = endedAt
      return
    }
    // «Mayo, …»: el pedido, con el modelo preciso.
    this.clock?.speechEnded(endedAt)
    this.engine?.setMode("wake")
    this.setPhase("transcribing")
    let text = match.rest
    try {
      const full = await transcribeLocally(audio, this.config.language)
      text = stripWakeWord(full) || text
    } catch {}
    void this.handleText(text)
  }

  private onNoSpeech() {
    if (this.confirming) return this.answerConfirmation(false)
    if (this.dictation) return void this.endDictation("Terminé el dictado.")
    // Dejó la frase colgando y no siguió: se pide tal cual.
    const held = this.held
    if (held) {
      this.held = null
      return void this.handleText(held.text)
    }
    this.clock?.noSpeech()
    this.finishTurn()
    void this.sleep()
  }

  private async onPhrase(heard: Float32Array, endedAt: number) {
    this.awaitingCommandSince = null
    // Siguió hablando tras una pausa: se transcribe todo junto (mejor contexto).
    const held = this.held
    this.held = null
    const audio = held ? joinAudio(held.audio, heard) : heard
    const clock = this.clock ?? createTurnClock("followup")
    this.clock = clock
    clock.speechEnded(endedAt)
    this.earcon("done")
    // Mientras transcribe y piensa, solo la palabra lo interrumpe.
    this.engine?.setMode("wake")
    this.setPhase("transcribing")

    let text = ""
    try {
      text = stripWakeWord(
        await transcribeLocally(audio, this.config.language, {
          prompt: this.vocabulary()
        })
      )
    } catch (error) {
      clock.failed()
      this.finishTurn()
      this.setPhase("error", {
        error: error instanceof Error ? error.message : "No te entendí."
      })
      return
    }
    if (!held && !this.confirming && isDangling(text)) {
      this.held = { audio, text }
      return this.listen(SITE.assistant.continuationMs, { heard: `${text}…` })
    }
    await this.handleText(text)
  }

  /** Lo que entendió: confirmar, cancelar, una rutina o preguntarle al modelo. */
  private async handleText(text: string) {
    const clock = this.clock ?? createTurnClock("followup")
    this.clock = clock
    clock.transcribed(text)
    this.patch({ heard: text })

    if (this.confirming) {
      const decision = parseConfirmation(text)
      if (decision !== null) return this.answerConfirmation(decision)
      await this.speak("¿Sí o no?")
      return this.listen()
    }
    if (this.clarifying) return this.answerClarify(text)
    if (this.dictation) return this.dictate(text)
    if (isUnclear(text) && this.canAskAgain) {
      // Lo llamaste y no se entendió: pregunta una vez en vez de adivinar.
      this.canAskAgain = false
      await this.speak("¿Cómo dijiste?")
      return this.listen()
    }
    if (isUnclear(text) || isCancel(text)) {
      clock.cancelled()
      this.finishTurn()
      return void this.sleep()
    }
    const local = parseLocalCommand(text)
    if (local) return this.runLocalCommand(local)
    await this.routinesLoading
    const routine = matchRoutine(text, this.routines)
    if (routine) return void this.runRoutine(routine)
    void this.send(text, text)
  }

  private async send(text: string, heard: string) {
    // Trabajando: lo que dices le llega en su siguiente paso («no, en la otra carpeta»).
    if (this.busy && !isCancel(text)) {
      const sent = await fetch(SITE.routes.api.workSteer, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: VOICE_THREAD_ID, text })
      })
        .then((response) => response.ok)
        .catch(() => false)
      if (sent) {
        this.earcon("done")
        this.patch({ heard })
        return
      }
    }
    if (this.busy) await this.chat.stop()
    this.stopReading()
    this.lastTurnAt = Date.now()
    this.clock?.sent()
    this.setPhase("thinking", { heard, answer: "", tools: [] })
    this.retried = false
    this.warnedRetry = false
    this.startFiller()
    void this.chat.sendMessage({
      text,
      metadata: { createdAt: new Date().toISOString() }
    })
  }

  /** Una rutina: acciones y frases aquí mismo; las preguntas, juntas al modelo. */
  private async runRoutine(routine: Routine) {
    this.clock?.routine(routine.id)
    this.setPhase("thinking", { answer: routine.name, tools: [] })
    const asks: string[] = []
    for (const step of routine.steps) {
      if (step.kind === "say") {
        this.setPhase("speaking", { answer: step.text })
        await this.speak(step.text)
      }
      if (step.kind === "ask") asks.push(step.prompt)
      if (step.kind === "action") {
        const id = crypto.randomUUID()
        const label = capitalize(desktopToolLabel(step.tool, step.input))
        this.putTool({ id, label, state: "running" })
        const result = await runDesktopTool(step.tool, step.input)
        this.clock?.tool(step.tool)
        this.clock?.action(result.ok)
        this.putTool({ id, label, state: result.ok ? "done" : "error" })
      }
    }
    if (asks.length > 0) return this.send(asks.join("\n"), routine.name)
    this.afterAnswer()
  }

  private answerConfirmation(approved: boolean) {
    const pending = this.confirming
    this.confirming = null
    if (!pending) return
    this.earcon(approved ? "done" : "error")
    this.engine?.setMode("wake")
    this.setPhase("thinking")
    void this.respondApproval(pending, approved)
  }

  /** Primero el «sí» o el «no»; con «sí», la acción del computador corre después. */
  private async respondApproval(
    pending: { approvalId: string; part: ToolPart },
    approved: boolean
  ) {
    await this.chat.addToolApprovalResponse({
      id: pending.approvalId,
      approved
    })
    if (approved) await this.runReadyCalls([approvedPart(pending.part)])
  }

  // --- La respuesta ------------------------------------------------------------

  private createChat() {
    // Todo lo que le pides por voz queda en su conversación local («Mayo · voz»).
    const chat = new Chat<ChatMessage>({
      id: VOICE_THREAD_ID,
      transport: new DefaultChatTransport<ChatMessage>({
        api: SITE.routes.api.work,
        prepareSendMessagesRequest: ({ id, messages, trigger, body }) => ({
          body: {
            id,
            message: messages.at(-1),
            trigger,
            ...this.requestBody(),
            ...body
          }
        })
      }),
      // Sigue solo tras una acción del computador o tras tu "sí".
      // Un «sí» a una acción del computador espera a su resultado.
      sendAutomaticallyWhen: (options) =>
        !awaitsDesktopRun(options.messages) &&
        (lastAssistantMessageIsCompleteWithToolCalls(options) ||
          lastAssistantMessageIsCompleteWithApprovalResponses(options)),
      /*
       * Nada del computador corre en `onToolCall`: el SDK lo llama antes de
       * que llegue la petición de permiso. Corre al terminar la respuesta (lo
       * que no pidió permiso) o tras tu «sí» (`respondApproval`).
       */
      onToolCall: ({ toolCall }) => {
        if (toolCall.toolName === "clarify") this.startClarify(toolCall)
      },
      onFinish: ({ message, isAbort, isError }) => {
        if (!isAbort && !isError) void this.runReadyCalls(message.parts)
      },
      onData: (part) => {
        // El proveedor está ocupado: se avisa una vez y se sigue intentando.
        if (part.type !== "data-retry" || this.warnedRetry) return
        this.warnedRetry = true
        this.stopFiller()
        void this.speak("El modelo está ocupado, sigo intentando.")
      },
      onError: (error) => this.onChatError(error)
    })
    const stopMessages = chat["~registerMessagesCallback"](
      () => this.onAnswer(),
      SITE.ai.streamThrottleMs
    )
    const stopStatus = chat["~registerStatusCallback"](() => this.onStatus())
    this.unsubscribe = () => {
      stopMessages()
      stopStatus()
    }
    return chat
  }

  private requestBody() {
    const { model } = this.config
    return {
      model: model.id,
      tools: model.tools,
      effort: model.reasoning ? "low" : undefined,
      voice: true,
      desktop: true,
      workspace: this.config.workspace || null
    }
  }

  private get busy() {
    return this.chat.status === "submitted" || this.chat.status === "streaming"
  }

  private get answer() {
    const last = this.chat.messages.at(-1)
    return last?.role === "assistant" ? last : undefined
  }

  /** Las acciones del computador que ya pueden correr; cada resultado sigue la respuesta. */
  private runReadyCalls(parts: ChatMessage["parts"]) {
    return runReadyDesktopCalls(parts, this.startedCalls, (call, result) => {
      this.clock?.action(result.ok)
      const base = { tool: call.toolName as never, toolCallId: call.toolCallId }
      void this.chat.addToolOutput(
        result.ok
          ? { ...base, output: result.output as never }
          : { ...base, state: "output-error", errorText: result.error }
      )
    })
  }

  /** El agente pregunta (clarify): la primera pregunta en voz alta. */
  private startClarify(toolCall: { toolCallId: string; input: unknown }) {
    const questions =
      (toolCall.input as { questions?: ClarifyQuestion[] }).questions ?? []
    if (questions.length === 0) return
    this.clarifying = {
      toolCallId: toolCall.toolCallId,
      questions,
      answers: {}
    }
    void this.askClarify()
  }

  private async askClarify() {
    const pending = this.clarifying
    if (!pending) return
    const question = pending.questions.find(
      (item) => !(item.question in pending.answers)
    )
    if (!question) return
    const spoken = `${question.question} ${spokenOptions(question.options.map((option) => option.label))}`
    this.stopFiller()
    this.setPhase("confirming", { answer: spoken })
    await this.speak(spoken)
    this.listen()
  }

  /** Lo que respondiste: la opción que nombraste o tus palabras tal cual. */
  private answerClarify(text: string) {
    const pending = this.clarifying
    if (!pending) return
    const question = pending.questions.find(
      (item) => !(item.question in pending.answers)
    )
    if (question) {
      const said = normalizeWords(text)
      const option = question.options.find((item) =>
        said.includes(normalizeWords(item.label))
      )
      pending.answers[question.question] = option?.label ?? text
    }
    const missing = pending.questions.some(
      (item) => !(item.question in pending.answers)
    )
    if (missing) return void this.askClarify()
    this.clarifying = null
    this.earcon("done")
    this.engine?.setMode("wake")
    this.setPhase("thinking")
    void this.chat.addToolOutput({
      tool: "clarify" as never,
      toolCallId: pending.toolCallId,
      output: { answers: pending.answers } as never
    })
  }

  /** Llegó más respuesta: se lee mientras se escribe; los pasos van al HUD. */
  private onAnswer() {
    const answer = this.answer
    if (!answer) return
    const text = messageText(answer)
    const parts = answer.parts.filter(isToolUIPart)
    for (const part of parts) this.clock?.tool(getToolOrDynamicToolName(part))

    // Un permiso pendiente: lo pregunta en voz alta y espera "sí" o "no".
    const approval = parts.find((part) => part.state === "approval-requested")
    if (approval?.approval && !this.confirming) {
      this.confirming = { approvalId: approval.approval.id, part: approval }
      const question = `¿Confirmas ${toolPhrase(approval)}?`
      this.setPhase("confirming", {
        tools: parts.map(toolStep),
        answer: question
      })
      void this.speak(question).then(() => this.listen())
      return
    }

    if (text) this.clock?.firstToken()
    this.patch({
      tools: parts.map(toolStep),
      answer: text.slice(-SITE.assistant.hudAnswerChars)
    })
    this.read(answer.id, spokenText(answer, !this.busy))
  }

  private onStatus() {
    const answer = this.answer
    const spoken = answer ? spokenText(answer, !this.busy) : ""
    if (answer) this.read(answer.id, spoken)
    // Terminó sin nada que leer (solo herramientas, o una respuesta vacía).
    if (
      this.busy ||
      this.confirming ||
      this.clarifying ||
      this.state.phase !== "thinking"
    )
      return
    if (this.reading && !this.reading.finished) return
    if (!spoken.trim()) this.afterAnswer()
  }

  /** Tras una acción la respuesta sigue en el mismo mensaje: se lee lo nuevo. */
  private read(id: string, text: string) {
    let reading = this.reading
    const continues = reading?.id === id
    if (
      !reading ||
      !continues ||
      (reading.finished && text.length > reading.until)
    ) {
      if (!text.trim()) return
      if (!continues) this.stopReading()
      const from = continues && reading ? reading.until : 0
      const clock = this.clock
      const speaker = createSpeaker(this.config.voiceId, {
        onStart: () => {
          this.stopFiller()
          clock?.firstAudio()
          this.setPhase("speaking", { timings: clock?.timings() ?? {} })
        },
        onEnd: () => this.afterSpeech()
      })
      reading = { id, speaker, from, until: from, finished: false }
      this.reading = reading
    }
    if (reading.finished) return
    const fresh = text.slice(reading.from)
    if (this.busy) reading.speaker.add(fresh)
    else {
      reading.speaker.finish(fresh)
      reading.finished = true
      reading.until = text.length
      this.lastSpoken = text
    }
  }

  /** Terminó de leer: si el modelo sigue (tras una acción), espera; si no, cierra. */
  private afterSpeech() {
    if (this.busy || this.confirming || this.clarifying) return
    this.afterAnswer()
  }

  /** Respondió: escucha unos segundos más sin la palabra. */
  private afterAnswer() {
    this.stopFiller()
    this.canAskAgain = false
    this.reading = null
    this.finishTurn()
    this.clock = null
    if (!this.engine || !this.config.followUpMs) return void this.sleep()
    this.listen(this.config.followUpMs)
  }

  private onChatError(error: Error) {
    // El modelo del asistente falló (saturado, límite): una vez con el de la cuenta.
    const fallback = this.config.fallbackModel
    if (fallback && !this.retried && isRetryable(error.message)) {
      this.retried = true
      this.stopReading()
      void this.chat.regenerate({
        body: {
          model: fallback.id,
          tools: fallback.tools,
          effort: fallback.reasoning ? "low" : undefined
        }
      })
      return
    }
    this.stopReading()
    this.clock?.failed()
    this.finishTurn()
    const message = error.message || "No pude responder."
    this.setPhase("error", { error: message })
    this.earcon("error")
    // En voz, una frase corta; el detalle queda escrito en el HUD.
    void this.speak(spokenError(message))
  }

  /** «Olvida la conversación», «repite», «más despacio»: sin el modelo. */
  private async runLocalCommand(command: LocalCommand) {
    if (command === "dictate") return this.startDictation()
    if (command === "recap") return this.recap()
    this.clock?.cancelled()
    this.finishTurn()
    if (command === "reset") {
      await clearVoiceThread().catch(() => undefined)
      this.resetConversation()
      await this.say("Listo, empezamos de cero.")
    }
    if (command === "repeat") {
      await this.say(this.lastSpoken || "Todavía no he dicho nada.")
    }
    if (command === "slower" || command === "faster") {
      changeSpeechRate(command === "slower" ? -0.15 : 0.15)
      await this.say(
        command === "slower" ? "Así, más despacio." : "Así, más rápido."
      )
    }
    this.afterAnswer()
  }

  // --- Modo dictado ------------------------------------------------------------

  private async startDictation() {
    this.finishTurn()
    this.clock = null
    this.dictation = { typed: "" }
    await this.say(
      "Dicta. Lo escribo en la ventana que tengas al frente. Di «fin del dictado» para terminar."
    )
    this.listen(SITE.assistant.dictationSilenceMs, { answer: "Dictado" })
  }

  /** Una frase dictada: se pega en la ventana del frente (o termina el modo). */
  private async dictate(text: string) {
    const dictation = this.dictation
    if (!dictation) return
    if (isDictationEnd(text)) return this.endDictation("Listo.")
    const typed = dictationText(text, dictation.typed)
    if (typed) {
      const result = await runDesktopTool("pc_type_text", { text: typed })
      if (!result.ok) {
        return this.endDictation(
          "No pude escribir en esa ventana. Terminé el dictado."
        )
      }
      dictation.typed += typed
    }
    this.earcon("done")
    this.listen(SITE.assistant.dictationSilenceMs, {
      answer: `Dictado: ${dictation.typed.slice(-120)}`
    })
  }

  private async endDictation(message: string) {
    this.dictation = null
    await this.say(message)
    void this.sleep()
  }

  /** «¿Qué estaba haciendo?»: lo último de Work, contado por el modelo. */
  private async recap() {
    this.clock?.sent()
    const activity = await getRecentActivity().catch(() => "")
    if (!activity) {
      await this.say("No veo nada en Work de los últimos días.")
      return this.afterAnswer()
    }
    void this.send(`${RECAP_PROMPT}\n\n${activity}`, "¿Qué estaba haciendo?")
  }

  private async say(text: string) {
    this.setPhase("speaking", { answer: text, tools: [] })
    await this.speak(text)
  }

  /** Olvida lo hablado: la próxima pregunta empieza sin contexto. */
  private resetConversation() {
    this.interrupt()
    this.unsubscribe()
    this.chat = this.createChat()
    this.lastTurnAt = 0
    this.lastSpoken = ""
    this.held = null
  }

  /** Trabajando un rato sin decir nada: avisa una vez que sigue en ello. */
  private startFiller() {
    this.stopFiller()
    this.fillerTimer = setTimeout(() => {
      if (this.state.phase !== "thinking" || this.reading) return
      void this.speak("Dame un momento.")
    }, SITE.assistant.fillerAfterMs)
  }

  private stopFiller() {
    clearTimeout(this.fillerTimer)
    this.fillerTimer = undefined
  }

  /** Palabras que ayudan a whisper a escribir bien nombres (apps, carpetas, lo último dicho). */
  private vocabulary(): string {
    return buildVocabulary({
      ...this.config.vocabulary,
      recent: `${this.state.heard} ${this.lastSpoken}`
    })
  }

  // --- Pequeñas piezas -----------------------------------------------------------

  private listen(
    timeoutMs: number = this.config.listenMs,
    patch: Partial<AssistantHudState> = {}
  ) {
    this.engine?.setMode("command", timeoutMs)
    this.setPhase("listening", { heard: "", ...patch })
  }

  private async sleep() {
    this.manual = false
    if (this.config.wakeWord) {
      this.engine?.setMode("wake")
      this.setPhase("armed", { heard: "" })
    } else {
      await this.closeEar()
      this.setPhase("off", { heard: "" })
    }
  }

  private interrupt() {
    this.stopFiller()
    this.stopReading()
    if (this.busy) void this.chat.stop()
    this.confirming = null
  }

  private stopReading() {
    this.reading?.speaker.stop()
    this.reading = null
    stopSpeaking()
  }

  /** Lee algo que no viene del modelo (errores, recordatorios, confirmaciones). */
  private speak(text: string): Promise<void> {
    return new Promise((resolve) => {
      createSpeaker(this.config.voiceId, { onEnd: () => resolve() }).finish(
        text
      )
    })
  }

  private earcon(kind: Parameters<typeof playEarcon>[0]) {
    if (this.config.earcons) playEarcon(kind)
  }

  private finishTurn() {
    const clock = this.clock
    if (!clock || clock.isFinished()) return
    const answer = this.answer
    clock.finish(answer ? messageText(answer).length : 0)
    this.events.onTurn(clock, this.chat.id)
  }

  private isIdle() {
    return ["off", "armed", "error"].includes(this.state.phase)
  }

  private putTool(step: AssistantToolStep) {
    this.patch({
      tools: [...this.state.tools.filter((item) => item.id !== step.id), step]
    })
  }

  private setPhase(
    phase: AssistantPhase,
    patch: Partial<AssistantHudState> = {}
  ) {
    this.emit({ ...this.state, ...patch, phase })
  }

  private patch(patch: Partial<AssistantHudState>) {
    this.emit({ ...this.state, ...patch })
  }

  private emit(state: AssistantHudState) {
    if (this.disposed) return
    this.state = state
    this.events.onState(state)
  }
}

/** Un paso del HUD a partir de una herramienta de la respuesta. */
function toolStep(part: ToolPart): AssistantToolStep {
  const info = describeToolCall(part)
  const name = getToolOrDynamicToolName(part)
  const label = isDesktopToolName(name)
    ? capitalize(desktopToolLabel(name, part.input))
    : info.status === "running"
      ? info.runningLabel
      : info.label
  return {
    id: part.toolCallId,
    label,
    state:
      info.status === "running"
        ? "running"
        : info.status === "done"
          ? "done"
          : "error"
  }
}

/** "bloquear el equipo" / "usar Gmail · send", para la pregunta en voz alta. */
function toolPhrase(part: ToolPart) {
  const name = getToolOrDynamicToolName(part)
  if (isDesktopToolName(name)) return desktopToolLabel(name, part.input)
  // Un comando no se deletrea: «ejecutar un comando de git» (el resto, en el HUD).
  if (name === "sh_run" || name === "sh_start") {
    const command = String((part.input as { command?: unknown })?.command ?? "")
    const program = /^[a-z][\w-]{1,20}(?=\s|$)/i.exec(command.trim())?.[0]
    return program
      ? `ejecutar un comando de ${program}`
      : "ejecutar un comando en la terminal"
  }
  const work = describeWorkTool(
    name,
    (part.input ?? {}) as Record<string, unknown>
  )
  if (work) return work.intent
  return describeToolCall(part).runningLabel.replace(/…$/, "").toLowerCase()
}

function joinAudio(first: Float32Array, second: Float32Array) {
  const audio = new Float32Array(first.length + second.length)
  audio.set(first)
  audio.set(second, first.length)
  return audio
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

interface ClarifyQuestion {
  question: string
  options: { label: string }[]
}

/** «Documentos, Escritorio o Descargas». */
function spokenOptions(labels: string[]) {
  if (labels.length === 0) return ""
  if (labels.length === 1) return `${labels[0]}?`
  return `¿${labels.slice(0, -1).join(", ")} o ${labels.at(-1)}?`
}

/** Para comparar lo que oyó con una opción: sin tildes, mayúsculas ni signos. */
function normalizeWords(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9ñ ]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}
