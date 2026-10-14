import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { type AgentStore, openStore } from "@may-o/agent"
import { type PermissionMode, readConfig } from "../config"
import type { HostLimits } from "../host"
import { type ModelResolver, type ModelSources, resolveModel } from "../models"
import { providerKey } from "../secrets"
import type { CliSession } from "../session"
import { guestShell } from "./sandbox"
import { type ServerUser, userData, userFiles, userRoot } from "./users"
import { userKey } from "./vault"

/*
 * Lo de cada persona en el servidor: su SQLite, sus ajustes, sus modelos
 * (solo sus claves; nunca las de la dueña ni su cuenta de May-O) y sus
 * límites. Quien no es dueña trabaja encerrada en su carpeta; su terminal
 * corre en un contenedor de Docker que solo ve esa carpeta (sandbox.ts, D8)
 * y, si no hay Docker, no tiene terminal.
 */

/** Lo del equipo que una invitada nunca ve (procesos, trabajos programados). */
const GUEST_ALWAYS_HIDDEN = [
  "sys_info",
  "sys_processes",
  "sys_kill",
  "job_manage"
]
const SHELL_TOOLS = ["sh_run", "sh_start", "sh_read", "sh_stop"]

/** Sin sandbox, una persona invitada no corre comandos en el equipo. */
export const GUEST_HIDDEN_TOOLS = [...SHELL_TOOLS, ...GUEST_ALWAYS_HIDDEN]

const GUEST_NOTE =
  "Trabajas en un servidor compartido: solo puedes tocar los archivos de la carpeta de esta persona y no tienes terminal. Si algo necesita un comando, dilo y propón cómo hacerlo de otra forma."
const SANDBOX_NOTE =
  "Trabajas en un servidor compartido: solo puedes tocar los archivos de la carpeta de esta persona. Tu terminal (sh_*) es bash en un contenedor Linux aislado donde esa carpeta es /workspace; no ve nada más del equipo y por defecto no tiene red (no instales paquetes de internet salvo que funcione)."

export interface UserSettings {
  model?: string
  auxModel?: string
  mode?: PermissionMode
}

export interface UserSpace {
  user: ServerUser
  store: AgentStore
  isAdmin: boolean
  settings: () => UserSettings
  saveSettings: (changes: UserSettings) => UserSettings
  resolve: ModelResolver
  /** Su clave de un proveedor (notas de voz con Whisper). */
  key: (provider: string) => Promise<string | null>
  limits: HostLimits
  /** La carpeta de una conversación (dentro de la suya si es invitada). */
  folderFor: (raw?: string) => string
  session: (threadId: string) => CliSession
}

const settingsFile = (id: string) => path.join(userRoot(id), "settings.json")

export function userSpace(user: ServerUser): UserSpace {
  const isAdmin = user.role === "admin"
  const files = userFiles(user.id)
  mkdirSync(files, { recursive: true })
  const store = openStore(userData(user.id))
  // Su terminal aislada (solo si es invitada y hay Docker).
  const shell = isAdmin ? null : guestShell(user.id, files)

  const settings = (): UserSettings => {
    try {
      const file = settingsFile(user.id)
      return existsSync(file)
        ? (JSON.parse(readFileSync(file, "utf8")) as UserSettings)
        : {}
    } catch {
      return {}
    }
  }
  const saveSettings = (changes: UserSettings) => {
    const next = { ...settings(), ...changes }
    writeFileSync(settingsFile(user.id), `${JSON.stringify(next, null, 2)}\n`)
    return next
  }

  const sources: ModelSources = {
    key: async (provider) =>
      userKey(user.id, provider) ?? (isAdmin ? providerKey(provider) : null),
    local: isAdmin || readConfig().serve?.shareLocalModels === true,
    account: false
  }
  const resolve: ModelResolver = (id) => resolveModel(id, readConfig(), sources)

  const folderFor = (raw?: string) => {
    if (isAdmin && raw && path.isAbsolute(raw)) return path.resolve(raw)
    const folder = path.resolve(files, raw ?? ".")
    const relative = path.relative(files, folder)
    if (relative.startsWith("..") || path.isAbsolute(relative)) {
      throw new Error("Esa carpeta está fuera de la tuya.")
    }
    mkdirSync(folder, { recursive: true })
    return folder
  }

  const session = (threadId: string): CliSession => {
    const thread = store.thread(threadId)
    if (!thread) throw new Error("No encontramos esta conversación.")
    const project = thread.projectId ? store.project(thread.projectId) : null
    return { store, threadId, folder: project?.folder ?? files }
  }

  return {
    user,
    store,
    isAdmin,
    settings,
    saveSettings,
    resolve,
    key: sources.key,
    limits: isAdmin
      ? { surface: "server" }
      : {
          surface: "server",
          jail: files,
          ...(shell
            ? {
                shell,
                hiddenTools: GUEST_ALWAYS_HIDDEN,
                extraPrompt: [SANDBOX_NOTE]
              }
            : { hiddenTools: GUEST_HIDDEN_TOOLS, extraPrompt: [GUEST_NOTE] })
        },
    folderFor,
    session
  }
}

const spaces = new Map<string, UserSpace>()

/** El espacio de esa persona, uno por proceso (se rehace si cambió su token). */
export function spaceFor(user: ServerUser): UserSpace {
  let space = spaces.get(user.id)
  if (!space || space.user.tokenHash !== user.tokenHash) {
    // Su contenedor anterior (si tenía) se borra; el nuevo se crea al primer comando.
    void space?.limits.shell?.dispose()
    space = userSpace(user)
    spaces.set(user.id, space)
  }
  return space
}
