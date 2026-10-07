// Copiado de may-o/src/features/shell/types.ts (scripts/sync-shared.mjs). No editar aquí.
import type { Profile } from "@/types/profile"

export interface ChatProject {
  id: string
  name: string
}

export interface ChatSummary {
  id: string
  title: string
  project: ChatProject | null
  /** Fijada arriba del sidebar. */
  pinned: boolean
}

/** Lo que se hace con una conversación desde el sidebar. Devuelven el error, si hubo. */
export interface ChatActions {
  rename: (id: string, title: string) => Promise<string | undefined>
  remove: (id: string) => Promise<string | undefined>
  move: (id: string, projectId: string | null) => Promise<string | undefined>
  pin: (id: string, pinned: boolean) => Promise<string | undefined>
  /** La saca del sidebar sin borrarla. */
  archive: (id: string) => Promise<string | undefined>
}

/** Lo que se hace con un proyecto desde el sidebar. Devuelven el error, si hubo. */
export interface ProjectActions {
  rename: (id: string, name: string) => Promise<string | undefined>
  remove: (id: string) => Promise<string | undefined>
}

/** Lo que carga toda página privada para su marco (`loadShell`). */
export interface ShellData {
  profile: Profile
  chats: ChatSummary[]
  projects: ChatProject[]
}
