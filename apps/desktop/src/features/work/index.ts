// Lo que `app/` y otras features usan de Work (el agente del PC) y de la voz local.
export { WorkDetail, hasWorkDetail } from "./components/work-detail"
export {
  canAllowAlways,
  describeWorkTool,
  workApprovalHint
} from "./libs/work-labels"
export { isWorkTool } from "./libs/work-names"
export { VOICE_THREAD_ID } from "./types"
export type {
  ForeignAgentsInfo,
  HubCandidateRow,
  HubReview,
  HubSkillRow
} from "./types"
export { WorkSpace } from "./sections/work-space"
export { WorkConversation } from "./sections/work-conversation"
export { WorkOnboarding } from "./sections/work-onboarding"
export { WorkActivityScreen } from "./sections/work-activity"
export { WorkHubSkills } from "./components/work-hub-skills"
