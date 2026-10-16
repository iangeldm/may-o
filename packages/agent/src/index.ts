/*
 * La puerta del motor del agente (mayo-agent-plan.md §4). Las caras
 * (escritorio, voz, más adelante la TUI y el servidor) usan solo esto; el
 * contrato con ellas (eventos, esquemas) está en @may-o/agent/protocol.
 */

export type { AgentHost, Platform, Surface } from "./host"
export { AGENT_CONFIG } from "./config"
export { runAgent, type RunAgentInput } from "./session/loop"
export { prepareHistory, usableTokens } from "./session/compaction"
export { isContextOverflow, isRetryable } from "./session/retry"
export {
  closeStores,
  openStore,
  type AgentStore,
  type StoredMessage
} from "./session/store"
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
export {
  type HubCandidate,
  type HubEntry,
  HubError,
  type HubFinding,
  type HubPlan,
  type HubStatus,
  checkHubSkills,
  formatHubRef,
  installHubSkill,
  listHubCandidates,
  parseHubRef,
  prepareHubInstall,
  readHubLock,
  removeHubSkill
} from "./skills/hub"
export {
  FOREIGN_AGENT_LABELS,
  type ForeignAgent,
  type ForeignSession,
  type ImportMemoryResult,
  type ImportSessionsResult,
  detectForeignAgents,
  foreignInstructions,
  importForeignSessions,
  importMemoryText,
  importedThreadId,
  readForeignSessions
} from "./import"
export {
  INSIGHTS_PROMPT,
  type Insights,
  computeInsights,
  formatInsights
} from "./insights"
export { rulesFromConfig, type PermissionRule } from "./permissions/rules"
export { commandPrefix } from "./permissions/command-split"
export { classifyCommand } from "./permissions/command-policy"
export { isBlocked, resolvePath } from "./permissions/path-policy"
export { guardContext, scanText } from "./prompt/scan"
export { redact } from "./permissions/redact"
export { ShadowGit, isGitRepo } from "./snapshot/git-snapshot"
export {
  applyWorktree,
  createWorktree,
  defaultWorktreeRoot,
  removeWorktree,
  worktreeChanges,
  type Worktree
} from "./snapshot/worktree"
export {
  createCheckpoint,
  previewTurns,
  previewUndo,
  undoLast,
  undoTurns
} from "./snapshot/checkpoints"
export { sendToRecycleBin } from "./tools/shell/system"
export {
  localShell,
  type ShellBackend,
  type ShellKind
} from "./tools/shell/backend"
export {
  DOCKER_DEFAULTS,
  WORKSPACE as SANDBOX_WORKSPACE,
  dockerShell,
  dockerStatus,
  pruneSandboxes,
  type DockerShellOptions,
  type DockerStatus
} from "./tools/shell/docker"
export {
  currentPlatform,
  detectPlatform,
  platformFor,
  type PlatformAdapter,
  type ProcessInfo
} from "./platform"
export { listJobs, updateJob, type AgentJob, SILENT } from "./jobs/jobs"
export { runDueJobs, type JobOutcome } from "./jobs/runner"
export { INVALID_TOOL } from "./session/repair"
export { partsTouchedExternal, wrapExternal } from "./tools/external"
export { default as INIT_PROMPT } from "./prompt/text/init.md"
export { default as PR_PROMPT } from "./prompt/text/pr.md"
export { listCustomAgents, type CustomAgent } from "./custom/agents"
export {
  RESERVED_COMMANDS,
  expandAgentMention,
  expandCustomCommand,
  expandSkillCommand,
  listCustomCommands,
  type CustomCommand
} from "./custom/commands"
