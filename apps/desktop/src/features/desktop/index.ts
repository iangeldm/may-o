// Lo propio del escritorio (Electron): barra de título, modo compacto, invocador rápido y ajustes del equipo.
export { BrowserNavButton } from "./components/browser-nav-button"
export { DesktopBridge } from "./components/desktop-bridge"
export { WhatsNewDialog } from "./components/whats-new-dialog"
export { WindowTools } from "./components/window-tools"
export { useDesktopSettings } from "./hooks/use-desktop-settings"
export { useSttStatus } from "./hooks/use-stt-status"
export { useTtsStatus } from "./hooks/use-tts-status"
export { DESKTOP_SCRIPT, getDesktop, openMayoBrowser } from "./libs/desktop"
export {
  LOCAL_VOICES,
  type LocalVoice,
  findLocalVoice,
  isLocalVoiceId,
  localVoiceId
} from "./libs/local-voices"
export { QuickLauncher } from "./sections/quick-launcher"
export type {
  AssistantCommand,
  AssistantHudState,
  AssistantPhase,
  AssistantTimings,
  AssistantToolStep,
  DesktopActionResult,
  DesktopInfo,
  DesktopSettings,
  DoctorCheck,
  DoctorReport,
  HotkeyName,
  LocalKeySummary,
  OpenInApp,
  SttStatus,
  TerminalInfo,
  TtsStatus,
  WhisperModel
} from "./types"
