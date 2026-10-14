import type { AgentHost } from "./host"
import type { Profile, ProfileId } from "./profiles/profiles"
import type { TurnGuards } from "./session/guards"
import type { AgentStore } from "./session/store"
import type { Skill } from "./skills/local-skills"
import type { Checkpoint } from "./snapshot/checkpoints"
import type { ReadTracker } from "./tools/fs/read-tracker"
import type { TurnBudget } from "./tools/truncate"

/*
 * El estado de un turno del agente que comparten el bucle y las
 * herramientas. Se arma una vez por respuesta (o por subagente).
 */
export interface AgentRuntime {
  host: AgentHost
  store: AgentStore
  threadId: string
  /** El mensaje de la persona que empezó este turno (punto de restauración). */
  turnId: string
  /** El perfil activo (plan_exit lo cambia a mitad del turno). */
  profile: {
    current: ProfileId
    /** Un agente propio (subagente): manda sobre `current`. */
    custom?: Profile
  }
  /** Permiso del modo de la conversación. */
  mode: "manual" | "auto"
  /** Herramientas con "Sí, siempre". */
  allowed: Set<string>
  /** ¿Entró contenido de afuera en este turno? */
  tainted: { value: boolean }
  budget: TurnBudget
  guards: TurnGuards
  tracker: ReadTracker
  checkpoint?: Checkpoint
  /** Skills de la cuenta (May-O Server) además de las locales. */
  accountSkills: Skill[]
  /** 0 = el agente principal; 1 = un subagente (no crea más). */
  depth: number
  abortSignal?: AbortSignal
}
