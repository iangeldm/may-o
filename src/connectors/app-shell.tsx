"use client"

import type { ReactNode } from "react"
import { useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { TooltipProvider } from "@/components/ui/tooltip"
import { SITE } from "@/config/site"
import {
  type ChatProject,
  ChatSidebar,
  type ChatSummary,
  deleteChats,
  useChatList,
  useModels
} from "@/features/chat"
import { useProjectList } from "@/features/projects"
import { type SettingsTab, UserMenu } from "@/features/user"
import type { ModelInfo } from "@/libs/ai/models"
import { findProvider } from "@/libs/ai/providers"
import { type Profile } from "@/types/profile"

/*
 * Conector del marco: une chat (conversaciones y modelos) ⇄ proyectos (el
 * árbol del sidebar) ⇄ usuario (menú y configuración). Todas las páginas
 * privadas van dentro; cada una toma del `Shell` lo que necesita.
 */

/** Lo que el marco le pasa a la pantalla de adentro. */
interface Shell {
  models: ModelInfo[]
  failedProviders: string[]
  /** `true` hasta que llega la lista de modelos. */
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
  openSettings: (tab: SettingsTab) => void
}

/** Lo que el marco necesita del servidor (lo arma `loadFrame`). */
export interface FrameData {
  profile: Profile
  chats: ChatSummary[]
  /** Los proyectos del sidebar (reciben las conversaciones arrastradas). */
  projects: ChatProject[]
}

interface AppShellProps extends FrameData {
  /** La conversación abierta (se resalta en el sidebar). */
  activeChatId?: string
  onNewChat?: () => void
  /** Tras borrar una conversación (p. ej. para salir de la abierta). */
  onChatDeleted?: (id: string) => void
  children: (shell: Shell) => ReactNode
}

/**
 * El marco de la app: sidebar con las conversaciones y los proyectos, menú
 * de usuario y configuración. Cada página privada va dentro.
 */
export function AppShell({
  profile,
  chats: initialChats,
  projects: initialProjects,
  activeChatId,
  onNewChat,
  onChatDeleted,
  children
}: AppShellProps) {
  const { chats, moveToTop, rename, remove, move } = useChatList(initialChats)
  const projectList = useProjectList(initialProjects)
  const { projects } = projectList
  const { models, failedProviders, loading } = useModels(profile)
  const router = useRouter()
  const pathname = usePathname()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [settingsTab, setSettingsTab] = useState<SettingsTab | null>(null)

  function openSettings(tab: SettingsTab | null) {
    setSettingsTab(tab)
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
          onRename={rename}
          onDelete={removeChat}
          onMove={moveChat}
          onRenameProject={projectList.rename}
          onDeleteProject={removeProject}
          footer={
            <UserMenu
              profile={profile}
              models={models.map((item) => ({
                id: item.id,
                name: `${item.name} · ${findProvider(item.source)?.name ?? item.source}`
              }))}
              settingsTab={settingsTab}
              onSettingsTabChange={openSettings}
              onDeleteAllChats={deleteChats}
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
