"use client"

import { useState } from "react"
import Link from "next/link"
import {
  CheckIcon,
  ChevronDownIcon,
  ExternalLinkIcon,
  FolderIcon,
  FolderMinusIcon
} from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu"
import { SITE } from "@/config/site"
import type { ChatProject } from "../../types"

interface ProjectSelectProps {
  /** `null` si la conversación no está en un proyecto. */
  project: ChatProject | null
  projects: ChatProject[]
  /** Devuelve el error, si hubo. */
  onChange: (projectId: string | null) => Promise<string | undefined>
}

/**
 * Selector de proyecto en la barra de la conversación: muestra dónde está y
 * permite meterla en un proyecto, cambiarla o sacarla.
 */
export function ProjectSelect({
  project,
  projects,
  onChange
}: ProjectSelectProps) {
  const [error, setError] = useState("")

  async function choose(projectId: string | null) {
    if (projectId === (project?.id ?? null)) return
    setError((await onChange(projectId)) ?? "")
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        title={error || undefined}
        className={`flex max-w-44 min-w-0 shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-sm transition-colors hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground ${error ? "text-destructive" : "text-muted-foreground"}`}
      >
        <FolderIcon className="size-4 shrink-0" />
        <span className="truncate">{project?.name ?? "Sin proyecto"}</span>
        <ChevronDownIcon className="size-3.5 shrink-0" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-60 rounded-xl p-1"
      >
        <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
          Mover a proyecto
        </DropdownMenuLabel>
        {projects.map((item) => (
          <DropdownMenuItem
            key={item.id}
            onSelect={() => choose(item.id)}
          >
            <FolderIcon />
            <span className="min-w-0 flex-1 truncate">{item.name}</span>
            {item.id === project?.id && <CheckIcon />}
          </DropdownMenuItem>
        ))}
        {projects.length === 0 && (
          <DropdownMenuItem asChild>
            <Link href={SITE.routes.projects}>
              <FolderIcon />
              Crear un proyecto
            </Link>
          </DropdownMenuItem>
        )}
        {project && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href={`${SITE.routes.projects}/${project.id}`}>
                <ExternalLinkIcon />
                Abrir el proyecto
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => choose(null)}>
              <FolderMinusIcon />
              Sacar del proyecto
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
