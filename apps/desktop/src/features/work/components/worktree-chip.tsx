"use client"

import type { ReactNode } from "react"
import { useState } from "react"
import {
  CheckIcon,
  ChevronDownIcon,
  FolderGit2Icon,
  GitForkIcon,
  ImportIcon,
  Trash2Icon
} from "lucide-react"
import { ConfirmDialog } from "@/components/confirm-dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu"
import { getDesktop } from "@/features/desktop"
import { plural } from "@/libs/format"
import { applyWorkWorktree } from "../actions/apply-work-worktree"
import { getWorkWorktree } from "../actions/get-work-worktree"
import { removeWorkWorktree } from "../actions/remove-work-worktree"
import type { WorkProject, WorkWorktree, WorktreeChanges } from "../types"

const CHIP =
  "flex h-7 min-w-0 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground"

/** El worktree de una conversación, tal como lo maneja la barra de estado. */
export interface WorktreeControl {
  /** El de la conversación (`null`: trabaja en la carpeta del proyecto). */
  current: WorkWorktree | null
  /** En una nueva: crear uno al enviar el primer mensaje. */
  isolated: boolean
  /** Todavía se puede elegir (la conversación no empezó). */
  choosable: boolean
  onIsolate: (isolated: boolean) => void
  /** Se quitó: la conversación sigue en la carpeta del proyecto. */
  onRemoved: () => void
}

interface WorktreeChipProps {
  threadId: string
  project: WorkProject
  control: WorktreeControl
  /** El agente trabaja: no se traen cambios a medias ni se quita. */
  busy: boolean
  /** Lo que pasó al traer o quitar (lo muestra la barra). */
  onNotice: (notice: { text: string; error: boolean }) => void
}

/**
 * Antes de empezar: trabajar en la carpeta del proyecto o en un worktree
 * aparte (otra carpeta con su rama `mayo/…`). Con worktree: traer sus
 * cambios al proyecto o quitarlo.
 */
export function WorktreeChip({
  threadId,
  project,
  control,
  busy,
  onNotice
}: WorktreeChipProps) {
  const [changes, setChanges] = useState<WorktreeChanges | null>(null)
  const [confirming, setConfirming] = useState(false)

  if (!control.current) {
    if (!control.choosable && control.isolated) {
      return (
        <span className={`${CHIP} cursor-default hover:bg-transparent`}>
          <GitForkIcon className="size-3.5 shrink-0" />
          Preparando el worktree…
        </span>
      )
    }
    if (!control.choosable) return null
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          className={CHIP}
          title="Dónde trabaja el agente"
        >
          {control.isolated ? (
            <GitForkIcon className="size-3.5 shrink-0" />
          ) : (
            <FolderGit2Icon className="size-3.5 shrink-0" />
          )}
          {control.isolated ? "Worktree aparte" : "En la carpeta"}
          <ChevronDownIcon className="size-3 shrink-0" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          side="top"
          align="start"
          className="w-72 rounded-xl p-1"
        >
          <ModeItem
            selected={!control.isolated}
            icon={<FolderGit2Icon />}
            title="En la carpeta del proyecto"
            detail="Cambia los archivos que tienes abiertos."
            onSelect={() => control.onIsolate(false)}
          />
          <ModeItem
            selected={control.isolated}
            icon={<GitForkIcon />}
            title="Worktree aparte"
            detail="Otra carpeta con su propia rama, desde tu último commit. Tu carpeta no se toca hasta que traigas los cambios."
            onSelect={() => control.onIsolate(true)}
          />
        </DropdownMenuContent>
      </DropdownMenu>
    )
  }

  const worktree = control.current

  async function load(open: boolean) {
    if (!open) return
    const found = await getWorkWorktree(threadId).catch(() => null)
    setChanges(found?.changes ?? null)
  }

  async function bring() {
    const result = await applyWorkWorktree(threadId)
    if (result.error) return onNotice({ text: result.error, error: true })
    const count = result.files?.length ?? 0
    onNotice({
      text: count
        ? `${plural(count, "archivo", "archivos")} en ${project.name}, sin commit.`
        : "No hay cambios para traer.",
      error: false
    })
  }

  async function remove() {
    // Una consola abierta en la carpeta no deja borrarla (Windows).
    const terminal = getDesktop()?.terminal
    const open = (await terminal?.list(worktree.folder)) ?? []
    await Promise.all(open.map((item) => terminal?.kill(item.id)))
    const result = await removeWorkWorktree(threadId)
    if (result.error) return result.error
    control.onRemoved()
    onNotice({
      text: result.branchKept
        ? `Worktree quitado; la rama ${result.branch} se queda con sus commits.`
        : "Worktree quitado.",
      error: false
    })
  }

  return (
    <>
      <DropdownMenu onOpenChange={(open) => void load(open)}>
        <DropdownMenuTrigger
          className={CHIP}
          title={`Worktree en ${worktree.folder}`}
        >
          <GitForkIcon className="size-3.5 shrink-0" />
          Worktree
          <ChevronDownIcon className="size-3 shrink-0" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          side="top"
          align="start"
          className="w-72 rounded-xl p-1"
        >
          <DropdownMenuLabel className="flex flex-col gap-0.5 text-xs font-normal text-muted-foreground">
            <span className="truncate font-medium text-foreground">
              {worktree.branch}
            </span>
            <span>
              {changes
                ? changes.files.length || changes.commits
                  ? `${plural(changes.files.length, "archivo distinto", "archivos distintos")} de ${project.name}${changes.commits ? ` · ${plural(changes.commits, "commit", "commits")}` : ""}`
                  : `Igual que tu último commit en ${project.name}`
                : "Revisando…"}
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={busy || !changes?.files.length}
            onSelect={() => void bring()}
          >
            <ImportIcon />
            Traer los cambios a {project.name}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={busy}
            variant="destructive"
            onSelect={() => setConfirming(true)}
          >
            <Trash2Icon />
            Quitar el worktree…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="¿Quitar el worktree?"
        confirmLabel="Quitar"
        onConfirm={remove}
      >
        Se borra {worktree.folder} con lo que no tenga commit (trae antes los
        cambios a {project.name} si los quieres). La rama {worktree.branch} se
        queda si tiene commits y sus terminales se cierran. Desde aquí el agente
        trabaja en la carpeta del proyecto.
      </ConfirmDialog>
    </>
  )
}

function ModeItem({
  selected,
  icon,
  title,
  detail,
  onSelect
}: {
  selected: boolean
  icon: ReactNode
  title: string
  detail: string
  onSelect: () => void
}) {
  return (
    <DropdownMenuItem
      onSelect={onSelect}
      className="items-start gap-2.5 py-2"
    >
      <span className="mt-0.5 [&>svg]:size-4">{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-medium">{title}</span>
        <span className="text-xs text-muted-foreground">{detail}</span>
      </span>
      {selected && <CheckIcon className="mt-0.5 size-4" />}
    </DropdownMenuItem>
  )
}
