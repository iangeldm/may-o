// Lo propio del escritorio (Electron): barra de título, modo compacto, invocador rápido y ajustes del equipo.
export { BrowserNavButton } from "./components/browser-nav-button"
export { DesktopBridge } from "./components/desktop-bridge"
export { WindowTools } from "./components/window-tools"
export { useDesktopSettings } from "./hooks/use-desktop-settings"
export { useSttStatus } from "./hooks/use-stt-status"
export { DESKTOP_SCRIPT, getDesktop, openMayoBrowser } from "./libs/desktop"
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
  HotkeyName,
  OpenInApp,
  SttStatus,
  WhisperModel
} from "./types"
