"use client"

import { useState } from "react"
import { EllipsisIcon, PencilIcon, Trash2Icon } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu"
import type { Project } from "../../types"
import { DeleteProjectDialog } from "./delete-project-dialog"
import { EditProjectDialog } from "./edit-project-dialog"

/** Nombre y descripción del proyecto, con el menú Editar / Eliminar. */
export function ProjectHeader({ project }: { project: Project }) {
  const [dialog, setDialog] = useState<"edit" | "delete" | null>(null)

  function onOpenChange(open: boolean) {
    if (!open) setDialog(null)
  }

  return (
    <header className="flex items-start gap-3">
      <div className="min-w-0 flex-1">
        <h1 className="font-heading text-3xl font-semibold tracking-tight text-balance md:text-4xl">
          {project.name}
        </h1>
        {project.description && (
          <p className="mt-2 max-w-2xl text-muted-foreground">
            {project.description}
          </p>
        )}
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Opciones del proyecto"
          className="mt-1 grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground"
        >
          <EllipsisIcon className="size-5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="w-44 rounded-xl p-1"
        >
          <DropdownMenuItem onSelect={() => setDialog("edit")}>
            <PencilIcon />
            Editar
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => setDialog("delete")}
          >
            <Trash2Icon />
            Eliminar
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <EditProjectDialog
        projectId={project.id}
        name={project.name}
        description={project.description}
        open={dialog === "edit"}
        onOpenChange={onOpenChange}
      />
      <DeleteProjectDialog
        projectId={project.id}
        name={project.name}
        open={dialog === "delete"}
        onOpenChange={onOpenChange}
      />
    </header>
  )
}
