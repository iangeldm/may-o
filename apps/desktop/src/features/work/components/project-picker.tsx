"use client"

import {
  CheckIcon,
  ChevronDownIcon,
  FolderOpenIcon,
  FolderPlusIcon
} from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu"
import type { WorkProject } from "../types"

/** En una conversación nueva: en qué proyecto (carpeta) trabaja el agente. */
export function ProjectPicker({
  projects,
  value,
  onChange,
  onAdd
}: {
  projects: WorkProject[]
  value: WorkProject
  onChange: (projectId: string) => void
  onAdd: () => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        title={value.folder}
        className="flex max-w-56 min-w-0 shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-expanded:bg-muted"
      >
        <FolderOpenIcon className="size-4 shrink-0" />
        <span className="truncate">{value.name}</span>
        <ChevronDownIcon className="size-3.5 shrink-0" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-64 rounded-xl p-1"
      >
        {projects.map((project) => (
          <DropdownMenuItem
            key={project.id}
            onSelect={() => onChange(project.id)}
            title={project.folder}
          >
            <FolderOpenIcon />
            <span className="min-w-0 flex-1 truncate">{project.name}</span>
            {project.id === value.id && <CheckIcon />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onAdd}>
          <FolderPlusIcon />
          Nuevo proyecto…
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
