import Link from "next/link"
import { FileTextIcon, FolderIcon, MessageSquareIcon } from "lucide-react"
import { SITE } from "@/config/site"
import { formatRelativeDate } from "@/libs/format"
import type { ProjectSummary } from "../../types"

/** Tarjeta de un proyecto: nombre, descripción y cuántos chats y documentos tiene. */
export function ProjectCard({ project }: { project: ProjectSummary }) {
  return (
    <Link
      href={`${SITE.routes.projects}/${project.id}`}
      className="group flex min-h-40 flex-col rounded-2xl bg-background p-5 transition-shadow hover:shadow-sm focus-visible:shadow-sm"
    >
      <span className="grid size-9 place-items-center rounded-lg bg-muted text-muted-foreground transition-colors group-hover:text-foreground">
        <FolderIcon className="size-4" />
      </span>
      <h2 className="mt-4 truncate font-heading text-lg font-semibold tracking-tight">
        {project.name}
      </h2>
      <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
        {project.description || "Sin descripción"}
      </p>
      <div className="mt-auto flex items-center gap-4 pt-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <MessageSquareIcon className="size-3.5" />
          {project.chatCount}
        </span>
        <span className="flex items-center gap-1.5">
          <FileTextIcon className="size-3.5" />
          {project.fileCount}
        </span>
        <span className="ml-auto">{formatRelativeDate(project.updatedAt)}</span>
      </div>
    </Link>
  )
}
