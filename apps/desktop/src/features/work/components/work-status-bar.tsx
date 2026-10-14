"use client"

import { useState } from "react"
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronDownIcon,
  FolderInputIcon,
  FolderOpenIcon,
  GitBranchIcon,
  GitCommitHorizontalIcon
} from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu"
import { plural } from "@/libs/format"
import { useGitStatus } from "../hooks/use-git-status"
import { useOpenIn } from "../hooks/use-open-in"
import { useWorkListContext } from "../hooks/use-work-list"
import type { WorkProject } from "../types"
import { OpenInItems } from "./open-in-menu"

const CHIP =
  "flex h-7 min-w-0 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"

/**
 * Encima del cuadro de texto de Work: en qué carpeta trabaja el agente (abrirla,
 * copiarla, cambiarla), la rama de git y los cambios sin commit (+ verde, − rojo).
 */
export function WorkStatusBar({
  project,
  busy,
  onReview
}: {
  project: WorkProject
  busy: boolean
  /** Abre la revisión de los cambios. */
  onReview?: () => void
}) {
  const list = useWorkListContext()
  const openIn = useOpenIn()
  const git = useGitStatus(project, busy)
  const [error, setError] = useState("")

  async function changeFolder() {
    setError("")
    setError((await list.changeProjectFolder(project.id)) ?? "")
  }

  return (
    <div className="mb-1.5 flex min-w-0 [scrollbar-width:none] items-center gap-1 overflow-x-auto px-1">
      <DropdownMenu>
        <DropdownMenuTrigger
          title={project.folder}
          className={`${CHIP} max-w-64 aria-expanded:bg-muted aria-expanded:text-foreground`}
        >
          <FolderOpenIcon className="size-3.5 shrink-0" />
          <span className="truncate">{project.folder}</span>
          <ChevronDownIcon className="size-3 shrink-0" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          side="top"
          align="start"
          className="w-60 rounded-xl p-1"
        >
          <OpenInItems
            folder={project.folder}
            openIn={openIn}
          />
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => void changeFolder()}>
            <FolderInputIcon />
            Cambiar carpeta…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {git && (
        <>
          <span
            className={`${CHIP} cursor-default hover:bg-transparent hover:text-muted-foreground`}
            title={
              git.branch
                ? `Rama ${git.branch}`
                : `HEAD suelta en ${git.commit ?? "un repo sin commits"}`
            }
          >
            {git.branch ? (
              <GitBranchIcon className="size-3.5 shrink-0" />
            ) : (
              <GitCommitHorizontalIcon className="size-3.5 shrink-0" />
            )}
            <span className="max-w-40 truncate">
              {git.branch ?? git.commit ?? "sin commits"}
            </span>
            {git.ahead > 0 && (
              <span
                className="flex items-center tabular-nums"
                title={`${plural(git.ahead, "commit", "commits")} por subir`}
              >
                <ArrowUpIcon className="size-3" />
                {git.ahead}
              </span>
            )}
            {git.behind > 0 && (
              <span
                className="flex items-center tabular-nums"
                title={`${plural(git.behind, "commit", "commits")} por bajar`}
              >
                <ArrowDownIcon className="size-3" />
                {git.behind}
              </span>
            )}
          </span>

          {git.files > 0 ? (
            <button
              type="button"
              onClick={onReview}
              className={`${CHIP} tabular-nums`}
              title={`${plural(git.files, "archivo cambiado", "archivos cambiados")} sin commit · Revisar`}
            >
              <span className="text-success">+{git.added}</span>
              <span className="text-destructive">−{git.removed}</span>
              <span className="text-muted-foreground">
                · {plural(git.files, "archivo", "archivos")}
              </span>
            </button>
          ) : (
            <span className="flex h-7 shrink-0 items-center px-1.5 text-xs text-muted-foreground">
              Sin cambios
            </span>
          )}
        </>
      )}

      {(error || openIn.error) && (
        <span
          role="alert"
          className="ml-1 truncate text-xs text-destructive"
        >
          {error || openIn.error}
        </span>
      )}
    </div>
  )
}
