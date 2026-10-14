/*
 * @may-o/agent/protocol: el contrato entre el motor y sus caras (escritorio, voz,
 * TUI, servidor y teléfono. Sin Node ni UI: se puede usar en el navegador.
 */

export {
  todoItemSchema,
  toDataPart,
  type AgentDataPart,
  type AgentEvent,
  type TodoItem
} from "./events"
export {
  clarifyInputSchema,
  clarifyQuestionSchema,
  type ClarifyInput
} from "./clarify"
export type { UndoPreview } from "./undo"
export { MAX_STEPS_RANGE } from "./limits"
export { SKILL_FILE_PATTERN, lintSkill, type LintSkill } from "./skill-lint"
