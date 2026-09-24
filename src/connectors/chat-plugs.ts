import type { ChatPlugs } from "@/features/chat"
import { getSkillCommands } from "@/features/skills"
import { ToolCall } from "@/features/tools"
import {
  ReadAloudBar,
  VoiceCall,
  VoiceControls,
  useReadAloud
} from "@/features/voice"

/*
 * Conector del chat: une chat ⇄ voz · herramientas · skills. El chat dice
 * qué forma tiene cada enchufe (`ChatPlugs`); aquí se enchufa la pieza de
 * cada feature. Si una no encaja, TypeScript avisa aquí.
 */
export const CHAT_PLUGS: ChatPlugs = {
  ToolCall,
  VoiceControls,
  VoiceCall,
  ReadAloudBar,
  useReadAloud,
  loadCommands: getSkillCommands
}
