// Lo que `app/` y otras features pueden usar del asistente de voz del escritorio.
export { AssistantHost } from "./sections/assistant-host"
export { AssistantHud } from "./sections/assistant-hud"
export { AssistantSettings } from "./sections/assistant-settings"
export { DesktopSettings } from "./sections/desktop-settings"
export { PulseDashboard } from "./sections/pulse-dashboard"
export { getPulse } from "./actions/get-pulse"
export {
  isDesktopTool,
  runDesktopTool,
  runReadyDesktopCalls
} from "./libs/client-tools"
export { approvedPart, awaitsDesktopRun } from "./libs/desktop-approval"
export type { RoutineTrigger } from "./libs/voice-modes"
