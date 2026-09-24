import Image from "next/image"
import Link from "next/link"
import { FileTextIcon } from "lucide-react"
import { SITE } from "@/config/site"
import type { SentFile } from "../../types"

/** Las imágenes enviadas en los chats, en cuadrícula (se abren en otra pestaña). */
export function SentImages({ files }: { files: SentFile[] }) {
  return (
    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {files.map((file, index) => (
        <li key={`${file.url}-${index}`}>
          <a
            href={file.url}
            target="_blank"
            rel="noreferrer"
            title={`${file.filename} · ${file.chatTitle}`}
            className="block overflow-hidden rounded-xl bg-sidebar transition-opacity hover:opacity-85"
          >
            <Image
              src={file.url}
              alt={file.filename}
              width={160}
              height={160}
              unoptimized
              className="aspect-square w-full object-cover"
            />
          </a>
        </li>
      ))}
    </ul>
  )
}

/** Los documentos enviados, cada uno con el chat donde se envió. */
export function SentDocuments({ files }: { files: SentFile[] }) {
  return (
    <ul className="flex flex-col gap-1">
      {files.map((file, index) => (
        <li
          key={`${file.url}-${index}`}
          className="flex items-center gap-3 rounded-xl bg-sidebar p-3"
        >
          <FileTextIcon className="size-4 shrink-0 text-muted-foreground" />
          <a
            href={file.url}
            target="_blank"
            rel="noreferrer"
            className="min-w-0 flex-1 truncate text-sm font-medium hover:underline"
          >
            {file.filename}
          </a>
          <Link
            href={`${SITE.routes.chat}/${file.chatId}`}
            className="max-w-40 shrink-0 truncate text-xs text-muted-foreground hover:text-foreground"
          >
            {file.chatTitle}
          </Link>
        </li>
      ))}
    </ul>
  )
}
