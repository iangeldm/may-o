"use client"

import Image from "next/image"
import type { FileUIPart } from "ai"
import { FileTextIcon, XIcon } from "lucide-react"
import { usePromptInputAttachments } from "@/components/ai-elements/prompt-input"

/** Los adjuntos que aún no se envían, con su botón para quitarlos. */
export function Attachments() {
  const attachments = usePromptInputAttachments()

  return (
    <ul
      aria-label="Adjuntos"
      className="flex gap-2 overflow-x-auto pt-1.5 pr-1.5"
    >
      {attachments.files.map((file) => (
        <li
          key={file.id}
          className="relative shrink-0"
        >
          <Attachment file={file} />
          <button
            type="button"
            onClick={() => attachments.remove(file.id)}
            aria-label={`Quitar ${file.filename ?? "adjunto"}`}
            className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-foreground text-background ring-2 ring-sidebar transition-opacity hover:opacity-85"
          >
            <XIcon className="size-3" />
          </button>
        </li>
      ))}
    </ul>
  )
}

/** Vista previa de un adjunto: la imagen en miniatura o el nombre del PDF. */
function Attachment({ file }: { file: FileUIPart }) {
  if (file.mediaType.startsWith("image/")) {
    return (
      <Image
        src={file.url}
        alt={file.filename ?? "Imagen adjunta"}
        width={56}
        height={56}
        unoptimized
        className="size-14 rounded-lg object-cover"
      />
    )
  }

  return (
    <span className="flex h-14 max-w-48 items-center gap-2 rounded-lg bg-background px-3">
      <FileTextIcon className="size-5 shrink-0 text-muted-foreground" />
      <span className="flex min-w-0 flex-col text-left">
        <span className="truncate text-sm font-medium text-foreground">
          {file.filename}
        </span>
        <span className="text-xs text-muted-foreground">PDF</span>
      </span>
    </span>
  )
}
