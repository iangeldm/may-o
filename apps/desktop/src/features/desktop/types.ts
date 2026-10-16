import type { RoutineTrigger } from "@/features/assistant"
import type { LocalKeySummary } from "../../libs/ai/local-providers"
import type {
  RemoteInstanceInput,
  RemoteInstanceSummary
} from "../../libs/remote-instance"

/*
 * La forma de lo que electron/preload.ts le da a la página (solo existe en el
 * escritorio). electron/ importa estos tipos para que ambos lados coincidan.
 */

/** Los modelos de whisper que se pueden elegir (electron/whisper.ts). */
export type WhisperModel = "base-q5_1" | "small-q5_1" | "large-v3-turbo-q5_0"

export type SttStatus =
  | { state: "idle" | "starting"; model: WhisperModel }
  /** `gpu`: corre en la tarjeta gráfica. */
  | { state: "ready"; model: WhisperModel; gpu?: boolean }
  | { state: "downloading"; model: WhisperModel; progress: number }
  | { state: "error"; model: WhisperModel; message: string }

/** En qué va Piper (electron/piper.ts) con la voz `voice` ("es_MX-claude-high"). */
export type TtsStatus =
  | { state: "idle" | "starting" | "ready"; voice: string }
  | { state: "downloading"; voice: string; progress: number }
  | { state: "error"; voice: string; message: string }

/** Ajustes de este computador (<userData>/desktop.json). */
export interface DesktopSettings {
  trayHint: boolean
  /** Escuchar la palabra de activación en segundo plano. */
  wakeWord: boolean
  /** 0 a 1: más alto = despierta con menos (y se equivoca más). */
  wakeSensitivity: number
  /**
   * Buscar «Mayo» con el detector ligero (openWakeWord) antes de whisper:
   * mucho menos CPU con ruido o conversación cerca.
   */
  wakeModel: boolean
  whisperModel: WhisperModel
  /** Transcribir con la tarjeta gráfica (NVIDIA): descarga ~285 MB una vez. */
  whisperGpu: boolean
  /** Abrir May-O escondida en la bandeja al iniciar sesión. */
  openAtLogin: boolean
  /** Resumen hablado una vez al día al desbloquear el equipo. */
  briefing: boolean
  /** Desde qué hora vale el resumen del día (0-23). */
  briefingHour: number
  /** Último día (AAAA-MM-DD) en que sonó el resumen. */
  briefingDay: string
  /** La carpeta de trabajo del asistente de voz ("" = tu carpeta personal). */
  assistantWorkspace: string
  /** El modelo con que responde el asistente de voz ("" = el predeterminado). */
  assistantModel: string
  /** Atajos globales ("" = el automático: el primero libre de la lista). */
  quickHotkey: string
  assistantHotkey: string
  /** Cerrar la ventana la deja en la bandeja (si no, sale de May-O). */
  closeToTray: boolean
  /** Al iniciar sesión, abrir escondida en la bandeja (si no, con la ventana). */
  startHidden: boolean
  /** El modo compacto queda encima de las demás ventanas. */
  compactOnTop: boolean
  /** La píldora del asistente: si se ve y dónde. */
  hud: boolean
  hudPosition: HudPosition
  /** Los sonidos cortos al despertar, entender y fallar. */
  earcons: boolean
  /** Tras despertarlo, cuánto espera a que hables (segundos). */
  listenSeconds: number
  /** Tras responder, cuánto sigue escuchando sin la palabra (segundos). */
  followUpSeconds: number
  /** El modo de permisos de una conversación nueva de Work. */
  workPermission: "manual" | "auto"
  /**
   * El modelo barato del agente: compactar, repasar la memoria, elegir el
   * perfil y el revisor de comandos ("" = el de la conversación).
   */
  auxModel: string
  /** El de los subagentes (explorar, investigar, organizar; "" = el de la conversación). */
  subagentModel: string
  /** Si el modelo de Work o de la voz falla, sigue con este ("" = ninguno). */
  fallbackModel: string
  /** El que mira imágenes locales (`vision_analyze`; "" = el de la conversación). */
  visionModel: string
  /** El que crea imágenes (`image_generate`; "" = ninguno: la herramienta no existe). */
  imageModel: string
  /**
   * Rutinas que corren solas en este equipo, por id: al desbloquear (o volver
   * de suspensión, o abrir May-O) dentro de una franja de horas y días.
   */
  routineTriggers: Record<string, RoutineTrigger>
  /** El último día (AAAA-MM-DD) en que corrió cada una (una vez al día). */
  routineTriggerDays: Record<string, string>
  /** Pasos por turno de Work (las guardas cortan antes un bucle). */
  maxSteps: number
  /** En modo Auto, un modelo barato revisa cada comando antes de correrlo. */
  smartReview: boolean
  /** Los trabajos programados corren (con May-O abierta o en la bandeja). */
  jobs: boolean
  /** Nombres que el asistente debe entender bien (uno por línea o con comas). */
  vocabulary: string
  /** La última versión cuyas novedades se mostraron ("" = recién instalada). */
  lastSeenVersion: string
}

export type { LocalKeySummary }

export type HudPosition = "bottom" | "top"

/** Los atajos globales de May-O. */
export type HotkeyName = "quick" | "assistant"

/** Lo que muestra Configuración → Escritorio → Datos. */
export interface DesktopInfo {
  version: string
  /** La carpeta de datos de May-O en este equipo. */
  dataDir: string
  /** Bytes que ocupa cada cosa. */
  sizes: { models: number; work: number; screens: number }
  /** Los atajos que quedaron registrados ("" si ninguno). */
  hotkeys: Record<HotkeyName, string>
  /** El nombre de la tarjeta NVIDIA, si hay (para ofrecer la GPU). */
  nvidia: string | null
}

/** Cómo salió una revisión del diagnóstico. */
export type DoctorStatus = "ok" | "warn" | "fail" | "info"

/** Una revisión del diagnóstico (electron/doctor.ts). */
export interface DoctorCheck {
  id: string
  label: string
  status: DoctorStatus
  /** Lo que se encontró, en una línea. */
  detail: string
  /** Qué hacer si algo falla. */
  hint?: string
}

/** Lo que muestra Configuración → Escritorio → Diagnóstico y la pantalla de fallo. */
export interface DoctorReport {
  /** ISO 8601. */
  createdAt: string
  version: string
  platform: string
  checks: DoctorCheck[]
  /** Las últimas líneas del registro del servidor local (rutas personales ocultas). */
  log: string
}

/**
 * Para qué se transcribe: "wake" busca «Mayo» (modelo rápido, siempre base);
 * "command" es lo que pides (el modelo elegido, más preciso).
 */
export type SttPurpose = "wake" | "command"

/** En qué va el asistente de voz (lo dibujan el HUD y la bandeja). */
export type AssistantPhase =
  | "off"
  | "armed"
  | "listening"
  | "transcribing"
  | "thinking"
  | "speaking"
  | "confirming"
  | "error"

export interface AssistantToolStep {
  id: string
  label: string
  state: "running" | "done" | "error"
}

/** Cuánto tardó cada parte del turno, en ms (la cinta del HUD). */
export interface AssistantTimings {
  /** Desde que dejaste de hablar hasta tener el texto. */
  understand?: number
  /** Desde el texto hasta la primera palabra de la respuesta. */
  think?: number
  /** Desde la primera palabra hasta que empezó a sonar. */
  voice?: number
  /** Desde que dejaste de hablar hasta oír la respuesta. */
  reflex?: number
}

export interface AssistantHudState {
  phase: AssistantPhase
  /** Lo que entendió de ti. */
  heard: string
  /** Lo que va respondiendo (texto plano). */
  answer: string
  tools: AssistantToolStep[]
  timings: AssistantTimings
  error?: string
}

/** Lo que el proceso principal le pide al asistente. */
export type AssistantCommand =
  | { type: "wake"; source: "hotkey" | "tray" | "launcher" }
  | { type: "sleep" }
  | { type: "briefing" }
  | { type: "say"; text: string }
  /** Una rutina que corre sola (al desbloquear, en su franja: `routineTriggers`). */
  | { type: "routine"; id: string }
  /** Olvidar la conversación en curso («Borrar conversación» de «Mayo · voz»). */
  | { type: "reset" }

/** Una app de este equipo que puede abrir una carpeta (Work → «Abrir en…»). */
export interface OpenInApp {
  id: string
  label: string
  kind: "editor" | "terminal" | "git" | "explorer"
  /** El ícono de la app como data URL (`null`: uno genérico). */
  icon: string | null
}

export type DesktopActionResult =
  { ok: true; output: unknown } | { ok: false; error: string }

export interface MayoDesktop {
  isDesktop: true
  platform: "win32" | "darwin" | "linux"
  /** "mica" en Windows 11: el sidebar deja ver el material de la ventana. */
  material: "mica" | "none"
  /** Mica, los botones de la ventana y los menús del sistema siguen el tema. */
  setTheme: (theme: string) => void
  toggleCompact: () => void
  /** Avisa ya con el estado actual. Devuelve cómo dejar de escuchar. */
  onCompactChange: (callback: (compact: boolean) => void) => () => void
  /** Una pregunta del invocador rápido, para abrirla en una conversación nueva. */
  onAsk: (callback: (text: string) => void) => () => void
  /** "Nueva conversación" desde la bandeja. */
  onNewChat: (callback: () => void) => () => void
  /** Desde el invocador: manda la pregunta a la ventana principal. */
  ask: (text: string) => void
  closeQuick: () => void
  /** El invocador volvió a aparecer (se limpia y toma el foco). */
  onQuickShown: (callback: () => void) => () => void

  /** WAV de 16 kHz → texto, con whisper.cpp local. `language`: "es", "en"… */
  transcribe: (
    wav: ArrayBuffer,
    language: string,
    prompt?: string,
    purpose?: SttPurpose
  ) => Promise<string>
  sttStatus: () => Promise<SttStatus>
  onSttStatus: (callback: (status: SttStatus) => void) => () => void
  /** Descarga el modelo y arranca el motor ya (para no esperar en la primera frase). */
  warmStt: () => Promise<void>

  /** Texto → WAV con Piper en este equipo (`voice`: "es_MX-claude-high"). */
  synthesize: (text: string, voice: string) => Promise<Uint8Array>
  ttsStatus: () => Promise<TtsStatus>
  onTtsStatus: (callback: (status: TtsStatus) => void) => () => void

  /** Cambia un atajo global; `ok: false` si otra app ya lo usa. "" = el automático. */
  setHotkey: (
    name: HotkeyName,
    accelerator: string
  ) => Promise<{ ok: boolean; accelerator: string }>
  /** Versión, carpeta de datos, espacio usado y atajos activos. */
  getInfo: () => Promise<DesktopInfo>
  /** Abre en el Explorador la carpeta de datos, de modelos o de registros. */
  openDataFolder: (which: "data" | "models" | "logs") => void
  /** Busca una versión nueva (solo en la app instalada). */
  checkForUpdates: () => Promise<string>
  /** Revisa servidor local, puerto, sesión, voz, SQLite, micrófono y registros. */
  runDoctor: () => Promise<DoctorReport>
  /** El diagnóstico como texto, ya copiado al portapapeles. */
  copyDoctor: () => Promise<string>
  /** Las claves de IA de este equipo (sin la clave: proveedor, últimos 4, dirección). */
  listLocalKeys: () => Promise<LocalKeySummary[]>
  /** Cifra y guarda una clave en este equipo (safeStorage). */
  saveLocalKey: (input: {
    provider: string
    apiKey?: string
    baseUrl?: string | null
  }) => Promise<{ ok: true } | { ok: false; error: string }>
  removeLocalKey: (provider: string) => Promise<void>
  /** Tu servidor propio (mayo serve), sin el token. `null` si no hay. */
  getRemoteInstance: () => Promise<RemoteInstanceSummary | null>
  /** Cifra el token y guarda la instancia (sin token: se queda el guardado). */
  saveRemoteInstance: (
    input: RemoteInstanceInput
  ) => Promise<{ ok: true } | { ok: false; error: string }>
  removeRemoteInstance: () => Promise<void>
  /**
   * Tras actualizar (solo la ventana principal, una vez): de qué versión a
   * cuál, para mostrar las novedades. `null` si no hay nada nuevo.
   */
  whatsNew: () => Promise<{ from: string; to: string } | null>
  /** En la pantalla de fallo de arranque: volver a intentar o salir. */
  bootAction: (action: "retry" | "logs" | "quit") => void

  getSettings: () => Promise<DesktopSettings>
  setSettings: (patch: Partial<DesktopSettings>) => Promise<DesktopSettings>
  onSettings: (callback: (settings: DesktopSettings) => void) => () => void

  /** Desde la ventana del asistente: su estado, para el HUD y la bandeja. */
  reportAssistant: (state: AssistantHudState) => void
  /** Desde el asistente: el volumen de su voz y del micrófono (0 a 1), para el orbe del HUD. */
  reportLevels: (levels: { ai: number; user: number }) => void
  onAssistantLevels: (
    callback: (levels: { ai: number; user: number }) => void
  ) => () => void
  /** En el HUD: el estado del asistente. */
  onAssistantState: (callback: (state: AssistantHudState) => void) => () => void
  /** En la ventana del asistente: lo que pide el proceso principal. */
  onAssistantCommand: (
    callback: (command: AssistantCommand) => void
  ) => () => void
  /** Despierta al asistente (botón de micrófono del invocador, etc.). */
  wakeAssistant: () => void
  /** Lo calla y lo vuelve a dormir (la × del HUD). */
  sleepAssistant: () => void
  /** Le hace olvidar la conversación en curso (tras borrar «Mayo · voz»). */
  resetAssistant: () => void
  /** Los nombres de las apps instaladas (para que whisper los escriba bien). */
  appNames: () => Promise<string[]>
  /** El HUD recibe clics solo sobre sus botones. */
  setHudInteractive: (interactive: boolean) => void
  /** Abre la ventana principal en una ruta de la app (p. ej. una conversación). */
  openInMain: (route: string) => void

  /** Una acción del computador (electron/actions.ts). */
  runAction: (name: string, input: unknown) => Promise<DesktopActionResult>
  /** El diálogo del sistema para elegir una carpeta (`null` si se cancela). */
  pickFolder: (start?: string) => Promise<string | null>
  /** Los editores, terminales y el Explorador instalados que abren una carpeta. */
  openInApps: () => Promise<OpenInApp[]>
  /** Abre la carpeta en esa app (`openInApps`). */
  openIn: (
    appId: string,
    folder: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>
  /**
   * Abre el navegador de Mayo al frente para que la persona inicie sesión a
   * mano (mismo perfil que usa Mayo). Sin dirección: un buscador.
   */
  openBrowser: (
    url?: string
  ) => Promise<{ ok: true; url: string } | { ok: false; error: string }>
  /** La terminal integrada de Work (solo la ventana principal). */
  terminal: TerminalBridge
}

/** Una consola abierta en la terminal integrada de Work. */
export interface TerminalInfo {
  id: string
  /** pwsh, powershell, zsh, bash… */
  name: string
  cwd: string
  exited: boolean
}

export interface TerminalBridge {
  create: (input: {
    cwd: string
    cols: number
    rows: number
  }) => Promise<TerminalInfo | { error: string }>
  write: (id: string, data: string) => void
  resize: (id: string, cols: number, rows: number) => void
  kill: (id: string) => Promise<void>
  /** Las abiertas en esa carpeta (siguen vivas al cambiar de conversación). */
  list: (cwd: string) => Promise<TerminalInfo[]>
  /** Lo que escribió hasta ahora, para mostrarlo al volver. */
  output: (id: string) => Promise<string>
  onData: (
    callback: (event: { id: string; data: string }) => void
  ) => () => void
  onExit: (
    callback: (event: { id: string; exitCode: number }) => void
  ) => () => void
}

declare global {
  interface Window {
    mayoDesktop?: MayoDesktop
  }
}
