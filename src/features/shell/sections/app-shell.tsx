"use client"

import type { ReactNode } from "react"
import { useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { TooltipProvider } from "@/components/ui/tooltip"
import { SITE } from "@/config/site"
import { type SettingsScope, type SettingsTab, UserMenu } from "@/features/user"
import type { ModelInfo } from "@/libs/ai/models"
import { findProvider } from "@/libs/ai/providers"
import { ChatSidebar } from "../components/chat-sidebar"
import { useChatList } from "../hooks/use-chat-list"
import { useModels } from "../hooks/use-models"
import { useProjectList } from "../hooks/use-project-list"
import type { ChatProject, ChatSummary, ShellData } from "../types"

/** Lo que el marco le pasa a la pantalla de adentro. */
export interface Shell {
  models: ModelInfo[]
  failedProviders: string[]
  modelsLoading: boolean
  chats: ChatSummary[]
  projects: ChatProject[]
  moveToTop: (id: string, title: string, project?: ChatProject | null) => void
  rename: (id: string, title: string) => Promise<string | undefined>
  remove: (id: string) => Promise<string | undefined>
  /** Mete una conversación en un proyecto (o la saca con `null`). */
  moveChat: (
    id: string,
    projectId: string | null
  ) => Promise<string | undefined>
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
  const { chats, moveToTop, rename, remove, move } = useChatList(data.chats)
  const projectList = useProjectList(data.projects)
  const { projects } = projectList
  const { models, failedProviders, loading } = useModels(profile)
  const router = useRouter()
  const pathname = usePathname()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [settingsTab, setSettingsTab] = useState<SettingsTab | null>(null)
  const [settingsScope, setSettingsScope] = useState<SettingsScope>("mine")

  function openSettings(
    tab: SettingsTab | null,
    scope: SettingsScope = "mine"
  ) {
    setSettingsTab(tab)
    setSettingsScope(scope)
    setSidebarOpen(false)
  }

  function startNewChat() {
    setSidebarOpen(false)
    onNewChat?.()
  }

  async function removeChat(id: string) {
    const error = await remove(id)
    if (error) return error
    onChatDeleted?.(id)
  }

  function moveChat(id: string, projectId: string | null) {
    return move(
      id,
      projects.find((project) => project.id === projectId) ?? null
    )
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
          chatActions={{ rename, remove: removeChat, move: moveChat }}
          projectActions={{ rename: projectList.rename, remove: removeProject }}
          footer={
            <UserMenu
              profile={profile}
              models={models.map((item) => ({
                id: item.id,
                name: `${item.name} · ${findProvider(item.source)?.name ?? item.source}`
              }))}
              settingsTab={settingsTab}
              onSettingsTabChange={(tab) => {
                // Cambiar de sección dentro del modal conserva la vista.
                setSettingsTab(tab)
                setSidebarOpen(false)
              }}
              settingsScope={settingsScope}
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
          rename,
          remove: removeChat,
          moveChat,
          openSidebar: () => setSidebarOpen(true),
          openSettings
        })}
      </div>
    </TooltipProvider>
  )
}
