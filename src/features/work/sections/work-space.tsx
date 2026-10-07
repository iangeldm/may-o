"use client"

import type { ReactNode } from "react"
import { SITE } from "@/config/site"
import { AppShell, type ShellData } from "@/features/shell"
import { WorkSidebar } from "../components/work-sidebar"
import { WorkListContext, useWorkList } from "../hooks/use-work-list"
import type { WorkIndex } from "../types"

interface WorkSpaceProps {
  shell: ShellData
  index: WorkIndex
  /** La conversación abierta (o "pulse"), para resaltarla en el sidebar. */
  activeId?: string
  /** El proyecto de la conversación nueva. */
  activeProjectId?: string
  children: ReactNode
}

/**
 * El marco de Work: el de siempre (menú de usuario, Configuración) con el
 * sidebar de Work. Lo de adentro lee la lista con `useWorkListContext` y el
 * marco con `useFrame`.
 */
export function WorkSpace({
  shell,
  index,
  activeId,
  activeProjectId,
  children
}: WorkSpaceProps) {
  const list = useWorkList(index)

  return (
    <WorkListContext value={list}>
      <AppShell
        data={shell}
        activeChatId={activeId}
        newChatHref={SITE.routes.work}
        sidebar={(close) => (
          <WorkSidebar
            list={list}
            activeId={activeId}
            activeProjectId={activeProjectId}
            onNavigate={close}
          />
        )}
      >
        {children}
      </AppShell>
    </WorkListContext>
  )
}
