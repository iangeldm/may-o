import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState
} from "react"
import { type Href, router, usePathname } from "expo-router"
import { SITE } from "@/config/site"
import { getChats, getProjectList } from "@/features/chat/api/chats"
import { deleteProject, updateProject } from "@/features/projects/api/projects"
import { getProfile } from "@/features/user/api/profile"
import type { SettingsTab } from "@/features/user/types"
import type { ModelInfo } from "@/libs/ai/models"
import type { Profile } from "@/types/profile"
import { useChatList } from "./hooks/use-chat-list"
import { useModels } from "./hooks/use-models"
import type {
  ChatActions,
  ChatProject,
  ChatSummary,
  ProjectActions
} from "./types"

/**
 * El marco de la app: lo que en la web es `AppShell` + `loadShell()`. Aquí
 * vive en el layout privado y cada pantalla lo lee con `useShell()`.
 */
export interface Shell {
  profile: Profile
  /** Vuelve a pedir el perfil (tras cambiar el nombre o una clave). */
  reloadProfile: () => Promise<void>
  /** Todos los modelos de tus claves: firman las respuestas, aunque estén ocultos. */
  models: ModelInfo[]
  /** Los que se eligen en el chat (sin los ocultos). */
  chatModels: ModelInfo[]
  /** Los que se eligen en la batalla (sin los ocultos si el filtro vale ahí). */
  battleModels: ModelInfo[]
  failedProviders: string[]
  modelsLoading: boolean
  chats: ChatSummary[]
  projects: ChatProject[]
  /** Vuelve a pedir conversaciones y proyectos (tras crear, renombrar o borrar uno). */
  reloadLists: () => Promise<void>
  moveToTop: (id: string, title: string, project?: ChatProject | null) => void
  /** Muestra el título mientras la IA lo escribe (no lo guarda). */
  showChatTitle: (id: string, title: string) => void
  chatActions: ChatActions
  /** Renombrar y borrar un proyecto desde el sidebar. */
  projectActions: ProjectActions
  sidebarOpen: boolean
  openSidebar: () => void
  closeSidebar: () => void
  /** La sección abierta de Configuración (`null` = cerrada). */
  settingsTab: SettingsTab | null
  openSettings: (tab: SettingsTab | null) => void
  /** El id de la conversación nueva (cambia con "Nueva conversación"). */
  newChatId: string
  startNewChat: () => void
}

/** Lo que el marco sabe mientras carga: solo si hay perfil o no. */
type ShellState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; shell: Shell }

const ShellContext = createContext<Shell | null>(null)

export function ShellProvider({
  children,
  fallback
}: {
  children: ReactNode
  /** Lo que se ve mientras carga o si falló (recibe el estado). */
  fallback: (status: "loading" | "error", retry: () => void) => ReactNode
}) {
  const state = useShellState()
  if (state.status !== "ready") return fallback(state.status, state.retry)
  return <ShellContext value={state.shell}>{children}</ShellContext>
}

export function useShell(): Shell {
  const shell = useContext(ShellContext)
  if (!shell) throw new Error("useShell va dentro de <ShellProvider>.")
  return shell
}

/** `loadShell()` de la web: perfil, conversaciones y proyectos. `null` sin perfil. */
async function loadShell() {
  const [profile, chats, projects] = await Promise.all([
    getProfile(),
    getChats(),
    getProjectList()
  ])
  return profile ? { profile, chats, projects } : null
}

function useShellState(): ShellState & { retry: () => void } {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [failed, setFailed] = useState(false)
  const [projects, setProjects] = useState<ChatProject[]>([])
  const chatList = useChatList()
  const { setChats } = chatList
  const { models, chatModels, failedProviders, loading } = useModels(profile)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [settingsTab, setSettingsTab] = useState<SettingsTab | null>(null)
  const [newChatId, setNewChatId] = useState(() => crypto.randomUUID())
  const pathname = usePathname()

  const apply = useCallback(
    (loaded: Awaited<ReturnType<typeof loadShell>>) => {
      if (!loaded) return setFailed(true)
      setFailed(false)
      setProfile(loaded.profile)
      setChats(loaded.chats)
      setProjects(loaded.projects)
    },
    [setChats]
  )

  useEffect(() => {
    let cancelled = false
    loadShell().then((loaded) => {
      if (!cancelled) apply(loaded)
    })
    return () => {
      cancelled = true
    }
  }, [apply])

  async function load() {
    setFailed(false)
    apply(await loadShell())
  }

  const reloadLists = useCallback(async () => {
    const [chats, list] = await Promise.all([getChats(), getProjectList()])
    setChats(chats)
    setProjects(list)
  }, [setChats])

  const reloadProfile = useCallback(async () => {
    const next = await getProfile()
    if (next) setProfile(next)
  }, [])

  if (!profile) {
    return { status: failed ? "error" : "loading", retry: load }
  }

  const chatActions: ChatActions = {
    rename: chatList.rename,
    // Al borrar la conversación abierta, se sale a una nueva.
    remove: async (id) => {
      const error = await chatList.remove(id)
      if (error) return error
      if (id === newChatId) setNewChatId(crypto.randomUUID())
      if (pathname === `${SITE.routes.chat}/${id}`) {
        router.replace(SITE.routes.chat as Href)
      }
    },
    move: (id, projectId) =>
      chatList.move(
        id,
        projects.find((project) => project.id === projectId) ?? null
      ),
    pin: chatList.pin,
    archive: chatList.archive
  }

  // use-project-list.ts de la web.
  const projectActions: ProjectActions = {
    rename: async (id, name) => {
      const { error } = await updateProject(id, { name })
      if (error) return error
      setProjects((current) =>
        current.map((project) =>
          project.id === id ? { ...project, name: name.trim() } : project
        )
      )
    },
    // Al borrar el proyecto abierto, se sale a la lista.
    remove: async (id) => {
      const { error } = await deleteProject(id)
      if (error) return error
      setProjects((current) => current.filter((project) => project.id !== id))
      if (pathname === `${SITE.routes.projects}/${id}`) {
        router.replace(SITE.routes.projects as Href)
      }
    }
  }

  return {
    status: "ready",
    retry: load,
    shell: {
      profile,
      reloadProfile,
      models,
      chatModels,
      battleModels: profile.hideModelsInBattle ? chatModels : models,
      failedProviders,
      modelsLoading: loading,
      chats: chatList.chats,
      projects,
      reloadLists,
      moveToTop: chatList.moveToTop,
      showChatTitle: chatList.showTitle,
      chatActions,
      projectActions,
      sidebarOpen,
      openSidebar: () => setSidebarOpen(true),
      closeSidebar: () => setSidebarOpen(false),
      settingsTab,
      openSettings: (tab) => {
        setSettingsTab(tab)
        setSidebarOpen(false)
      },
      newChatId,
      startNewChat: () => {
        setNewChatId(crypto.randomUUID())
        setSidebarOpen(false)
      }
    }
  }
}
