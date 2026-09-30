"use client"

import type { ReactNode } from "react"
import { useEffect, useState } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { TooltipProvider } from "@/components/ui/tooltip"
import { SITE } from "@/config/site"
import {
  type SettingsScope,
  type SettingsTab,
  type SettingsView,
  UserMenu,
  settingsFromParams
} from "@/features/user"
import { useShortcut } from "@/hooks/use-shortcut"
import type { ModelInfo } from "@/libs/ai/models"
import { findProvider } from "@/libs/ai/providers"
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
  models: ModelInfo[]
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
  children: (shell: Shell) => ReactNode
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
  children
}: AppShellProps) {
  const { profile } = data
  const chatList = useChatList(data.chats)
  const { chats, moveToTop } = chatList
  const projectList = useProjectList(data.projects)
  const { projects } = projectList
  const { models, failedProviders, loading } = useModels(profile)
  const router = useRouter()
  const pathname = usePathname()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  // Configuración puede venir pedida en la URL (?settings=connectors…).
  const searchParams = useSearchParams()
  const [settings, setSettings] = useState<SettingsView>(() =>
    settingsFromParams(searchParams)
  )
  const [dialog, setDialog] = useState<"search" | "shortcuts" | null>(null)

  useShortcut(SHORTCUTS.search, () => setDialog("search"))
  useShortcut(SHORTCUTS.help, () => setDialog("shortcuts"))
  useShortcut(SHORTCUTS.newChat, () => {
    router.push(SITE.routes.chat)
    startNewChat()
  })

  // Ya abierta, se quita de la URL para que recargar no la vuelva a abrir.
  useEffect(() => {
    if (searchParams.has("settings")) {
      window.history.replaceState(null, "", pathname)
    }
  }, [searchParams, pathname])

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

  async function removeProject(id: string) {
    const error = await projectList.remove(id)
    if (error) return error
    if (pathname === `${SITE.routes.projects}/${id}`) {
      router.push(SITE.routes.projects)
    }
  }

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex h-dvh">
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
          footer={
            <UserMenu
              profile={profile}
              models={models.map((item) => ({
                id: item.id,
                name: `${item.name} · ${findProvider(item.source)?.name ?? item.source}`
              }))}
              settings={settings}
              onSettingsTabChange={(tab) => {
                // Cambiar de sección conserva la vista; al cerrar se va el aviso.
                setSettings((current) => ({
                  ...current,
                  tab,
                  notice: tab ? current.notice : undefined
                }))
                setSidebarOpen(false)
              }}
              failedProviders={failedProviders}
            />
          }
        />

        {children({
          models,
          failedProviders,
          modelsLoading: loading,
          chats,
          projects,
          moveToTop,
          showChatTitle: chatList.showTitle,
          chatActions,
          openSidebar: () => setSidebarOpen(true),
          openSettings
        })}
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
