/*
 * La puerta del motor del agente (mayo-agent-plan.md §4). Las caras
 * (escritorio, voz, más adelante la TUI y el servidor) usan solo esto.
 */

export type { AgentHost, Platform, Surface } from "./host"
export type { AgentEvent, AgentDataPart, TodoItem } from "./events"
export { toDataPart } from "./events"
export { runAgent, type RunAgentInput } from "./session/loop"
export { prepareHistory, usableTokens } from "./session/compaction"
export { isContextOverflow, isRetryable } from "./session/retry"
export { openStore, type AgentStore, type StoredMessage } from "./session/store"
export {
  MAIN_PROFILES,
  PROFILES,
  isMainProfile,
  type MainProfileId,
  type ProfileId
} from "./profiles/profiles"
export { forcedProfile, selectProfile } from "./profiles/select"
export { reviewConversation, shouldReview } from "./memory/review"
export {
  applyMemoryOps,
  memoryPath,
  readEntries,
  usage as memoryUsage,
  type MemoryOp
} from "./memory/memory-store"
export {
  archiveSkill,
  curateSkills,
  curateSkillsDaily,
  listLocalSkills,
  mergeSkills,
  saveSkill,
  skillsIndexPrompt,
  type Skill
} from "./skills/local-skills"
export { rulesFromConfig, type PermissionRule } from "./permissions/rules"
export { commandPrefix } from "./permissions/command-split"
export { redact } from "./permissions/redact"
export { ShadowGit, isGitRepo } from "./snapshot/git-snapshot"
export { createCheckpoint, previewUndo, undoLast } from "./snapshot/checkpoints"
export { listJobs, updateJob, type AgentJob, SILENT } from "./jobs/jobs"
export { runDueJobs, type JobOutcome } from "./jobs/runner"
export { INVALID_TOOL } from "./session/repair"
export { partsTouchedExternal } from "./tools/external"
export { clarifyInputSchema, type ClarifyInput } from "./tools/plan-tools"
export { default as INIT_PROMPT } from "./prompt/text/init.md"
