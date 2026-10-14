"use client"

import type { ReactNode } from "react"
import { createContext, use, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { TooltipProvider } from "@/components/ui/tooltip"
import { SITE } from "@/config/site"
import { WindowTools } from "@/features/desktop"
import {
  type SettingsScope,
  type SettingsTab,
  type SettingsView,
  UserMenu
} from "@/features/user"
import { useShortcut } from "@/hooks/use-shortcut"
import type { ModelInfo } from "@/libs/ai/models"
import { SHORTCUTS } from "@/libs/shortcuts"
import { ChatSidebar } from "../components/chat-sidebar"
import { SearchDialog } from "../components/search-dialog"
import { ShortcutsDialog } from "../components/shortcuts-dialog"
import { useChatList } from "../hooks/use-chat-list"
import { useModels } from "../hooks/use-models"
import { useProjectList } from "../hooks/use-project-list"
import type { ChatActions, ChatProject, ChatSummary, ShellData } from "../types"

/** Lo que el marco le pasa a la pantalla de adentro. */
export interface Shell {
  /** Todos los modelos de tus claves: firman las respuestas, aunque estén ocultos. */
  models: ModelInfo[]
  /** Los que se eligen en el chat y los proyectos (sin los ocultos). */
  chatModels: ModelInfo[]
  /** Los que se eligen en la batalla (sin los ocultos si el filtro vale ahí). */
  battleModels: ModelInfo[]
  /** Los de Work y la voz: los del chat más los de este equipo (locales y claves propias). */
  workModels: ModelInfo[]
  failedProviders: string[]
  modelsLoading: boolean
  chats: ChatSummary[]
  projects: ChatProject[]
  moveToTop: (id: string, title: string, project?: ChatProject | null) => void
  /** Muestra el título mientras la IA lo escribe (no lo guarda). */
  showChatTitle: (id: string, title: string) => void
  /** Renombrar, borrar, mover (`null` = fuera del proyecto), fijar y archivar. */
  chatActions: ChatActions
  openSidebar: () => void
  /** Abre Configuración en esa sección (en el marketplace, con Mías o Descubrir). */
  openSettings: (tab: SettingsTab, scope?: SettingsScope) => void
}

interface AppShellProps {
  data: ShellData
  /** La conversación abierta (se resalta en el sidebar). */
  activeChatId?: string
  onNewChat?: () => void
  /** Tras borrar una conversación (p. ej. para salir de la abierta). */
  onChatDeleted?: (id: string) => void
  /**
   * Otro contenido para el sidebar (Work): reemplaza la navegación y las
   * conversaciones del chat. Recibe cómo cerrarlo (en móvil).
   */
  sidebar?: (close: () => void) => ReactNode
  /** Adónde lleva "Nueva conversación" (Ctrl+N). */
  newChatHref?: string
  /** La pantalla de adentro; sin función, la lee con `useFrame()`. */
  children: ((shell: Shell) => ReactNode) | ReactNode
}

const FrameContext = createContext<Shell | null>(null)

/** El marco de la página (modelos, abrir el sidebar…) desde cualquier componente de adentro. */
export function useFrame(): Shell {
  const frame = use(FrameContext)
  if (!frame) throw new Error("useFrame va dentro de AppShell.")
  return frame
}

/**
 * El marco de la app (sidebar, menú de usuario y configuración). Cada página
 * privada va dentro.
 */
export function AppShell({
  data,
  activeChatId,
  onNewChat,
  onChatDeleted,
  sidebar,
  newChatHref = SITE.routes.chat,
  children
}: AppShellProps) {
  const { profile } = data
  const chatList = useChatList(data.chats)
  const { chats, moveToTop } = chatList
  const projectList = useProjectList(data.projects)
  const { projects } = projectList
  const {
    models,
    chatModels,
    battleModels,
    workModels,
    failedProviders,
    loading
  } = useModels(profile)
  const router = useRouter()
  const pathname = usePathname()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [settings, setSettings] = useState<SettingsView>({
    tab: null,
    scope: "mine"
  })
  const [dialog, setDialog] = useState<"search" | "shortcuts" | null>(null)

  useShortcut(SHORTCUTS.search, () => setDialog("search"))
  useShortcut(SHORTCUTS.help, () => setDialog("shortcuts"))
  useShortcut(SHORTCUTS.newChat, () => {
    router.push(newChatHref)
    startNewChat()
  })

  function openSettings(tab: SettingsTab, scope: SettingsScope = "mine") {
    setSettings({ tab, scope })
    setSidebarOpen(false)
  }

  function startNewChat() {
    setSidebarOpen(false)
    onNewChat?.()
  }

  const chatActions: ChatActions = {
    rename: chatList.rename,
    remove: async (id) => {
      const error = await chatList.remove(id)
      if (error) return error
      onChatDeleted?.(id)
    },
    move: (id, projectId) =>
      chatList.move(
        id,
        projects.find((project) => project.id === projectId) ?? null
      ),
    pin: chatList.pin,
    archive: chatList.archive
  }

  const frame: Shell = {
    models,
    chatModels,
    battleModels,
    workModels,
    failedProviders,
    modelsLoading: loading,
    chats,
    projects,
    moveToTop,
    showChatTitle: chatList.showTitle,
    chatActions,
    openSidebar: () => setSidebarOpen(true),
    openSettings
  }

  async function removeProject(id: string) {
    const error = await projectList.remove(id)
    if (error) return error
    if (pathname === `${SITE.routes.projects}/${id}`) {
      router.push(SITE.routes.projects)
    }
  }

  return (
    <TooltipProvider delayDuration={300}>
      <div
        data-shell
        className="flex h-dvh"
      >
        <ChatSidebar
          chats={chats}
          projects={projects}
          activeId={activeChatId}
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          onNewChat={startNewChat}
          onSearch={() => {
            setSidebarOpen(false)
            setDialog("search")
          }}
          chatActions={chatActions}
          projectActions={{ rename: projectList.rename, remove: removeProject }}
          content={sidebar?.(() => setSidebarOpen(false))}
          footer={
            <UserMenu
              profile={profile}
              models={models}
              chatModels={chatModels}
              workModels={workModels}
              settings={settings}
              onSettingsTabChange={(tab) => {
                // Cambiar de sección dentro del modal conserva la vista.
                setSettings((current) => ({ ...current, tab }))
                setSidebarOpen(false)
              }}
              failedProviders={failedProviders}
            />
          }
        />

        {/* Opaco: con Mica solo el sidebar deja ver el material de la ventana. */}
        <div className="flex min-w-0 flex-1 bg-background">
          <FrameContext value={frame}>
            {typeof children === "function" ? children(frame) : children}
          </FrameContext>
        </div>
        <WindowTools />
      </div>

      <SearchDialog
        open={dialog === "search"}
        onOpenChange={(open) => setDialog(open ? "search" : null)}
        recentChats={chats}
      />
      <ShortcutsDialog
        open={dialog === "shortcuts"}
        onOpenChange={(open) => setDialog(open ? "shortcuts" : null)}
      />
    </TooltipProvider>
  )
}
