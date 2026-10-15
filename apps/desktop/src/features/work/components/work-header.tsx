"use client"

import type { ReactNode } from "react"
import {
  FolderOpenIcon,
  GitCompareArrowsIcon,
  MenuIcon,
  MicIcon,
  SquareTerminalIcon
} from "lucide-react"
import { ContextMeter, type ConversationInfo } from "@/features/chat"
import { getDesktop } from "@/features/desktop"
import { SHORTCUTS, shortcutKeys } from "@/libs/shortcuts"
import { cn } from "@/libs/utils"
import type { WorkProject } from "../types"
import { ClearVoiceButton } from "./clear-voice-button"
import { OpenInMenu } from "./open-in-menu"
import { UndoButton } from "./undo-button"

interface WorkHeaderProps {
  threadId: string
  /** `null`: la conversación de la voz. */
  project: WorkProject | null
  /** Donde trabaja el agente: la del proyecto o la de su worktree. */
  folder: string | null
  title: string
  /** Ya hay algo que deshacer posible (la conversación existe). */
  started: boolean
  /** Los mensajes y el contexto del modelo (para el medidor de contexto y costo). */
  info: ConversationInfo
  /** En una conversación nueva: otro proyecto (antes del primer mensaje). */
  projectPicker?: ReactNode
  onOpenSidebar: () => void
  /** Solo en «Mayo · voz»: tras borrar la conversación. */
  onCleared?: () => void
  /** La terminal integrada (sin ella, no hay botón). */
  terminal?: { open: boolean; onToggle: () => void }
  /** El panel de revisión (sin él, no hay botón). */
  review?: { open: boolean; onToggle: () => void }
}

function isMac() {
  return typeof navigator !== "undefined" && /Mac/.test(navigator.userAgent)
}

/**
 * Arriba de una conversación de Work: proyecto (abre su carpeta), título,
 * Deshacer, contexto/costo y «Abrir en…».
 */
export function WorkHeader({
  threadId,
  project,
  folder,
  title,
  started,
  info,
  projectPicker,
  onOpenSidebar,
  onCleared,
  terminal,
  review
}: WorkHeaderProps) {
  return (
    <header
      data-conversation-header
      className="window-drag window-inset-end flex h-14 shrink-0 items-center justify-between gap-2 px-3 md:px-6"
    >
      <button
        type="button"
        onClick={onOpenSidebar}
        aria-label="Abrir menú"
        className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground md:hidden"
      >
        <MenuIcon className="size-5" />
      </button>

      <div className="flex min-w-0 flex-1 items-center gap-1">
        {projectPicker ??
          (project ? (
            <button
              type="button"
              onClick={() =>
                void getDesktop()?.runAction("pc_open_path", {
                  path: folder ?? project.folder
                })
              }
              title={`Abrir ${folder ?? project.folder}`}
              className="flex max-w-56 min-w-0 items-center gap-1.5 rounded-md px-2 py-1 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <FolderOpenIcon className="size-4 shrink-0" />
              <span className="truncate">{project.name}</span>
            </button>
          ) : (
            <span className="flex shrink-0 items-center gap-1.5 px-2 py-1 text-sm text-muted-foreground">
              <MicIcon className="size-4" />
              Voz
            </span>
          ))}
        {title && (
          <>
            <span
              aria-hidden
              className="text-muted-foreground/60"
            >
              /
            </span>
            <p className="min-w-0 truncate text-sm font-medium">{title}</p>
          </>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {started && <UndoButton threadId={threadId} />}
        {started && onCleared && <ClearVoiceButton onCleared={onCleared} />}
        {info.messages.length > 0 && (
          <ContextMeter
            messages={info.messages}
            maxTokens={info.maxTokens}
          />
        )}
        {review && (
          <button
            type="button"
            onClick={review.onToggle}
            aria-pressed={review.open}
            aria-label={
              review.open ? "Cerrar la revisión" : "Revisar los cambios"
            }
            title="Revisión: cambios y archivos del proyecto"
            className={cn(
              "rounded-[9px] p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
              review.open && "bg-muted text-foreground"
            )}
          >
            <GitCompareArrowsIcon className="size-4" />
          </button>
        )}
        {terminal && (
          <button
            type="button"
            onClick={terminal.onToggle}
            aria-pressed={terminal.open}
            aria-label={
              terminal.open ? "Ocultar la terminal" : "Mostrar la terminal"
            }
            title={`Terminal (${shortcutKeys(SHORTCUTS.terminal, isMac()).join(" ")})`}
            className={cn(
              "rounded-[9px] p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
              terminal.open && "bg-muted text-foreground"
            )}
          >
            <SquareTerminalIcon className="size-4" />
          </button>
        )}
        {folder && <OpenInMenu folder={folder} />}
      </div>
    </header>
  )
}
