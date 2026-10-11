// Lo que el servidor (/api/work, /api/title, el asistente de voz y las páginas) usa de Work.
import "server-only"

export { workTools } from "@/agent/tools/work-tools"
export { workPrompt } from "./libs/work-prompt"
export { isWorkTool } from "./libs/work-names"
export { createCheckpoint } from "@/agent/snapshot/checkpoints"
export { voiceHistory } from "./libs/voice-history"
export {
  appendVoiceTurn,
  defaultWorkPermission,
  ensureThread,
  getProject,
  getThread,
  isValidId,
  localWorkAvailable,
  readIndex,
  readMessages,
  readVoiceTurns,
  removeLastAnswer,
  rewindMessages,
  saveMessage,
  updateThread,
  userDir
} from "./libs/local-store"
