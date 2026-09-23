import Image from "next/image"
import { FileTextIcon } from "lucide-react"
import { messageText } from "../../libs/messages"
import type { ChatMessage } from "../../types"

/** Tu mensaje: adjuntos encima y el texto tal cual, a la derecha. */
export function UserMessage({ message }: { message: ChatMessage }) {
  const files = message.parts.filter((part) => part.type === "file")
  const text = messageText(message)

  return (
    <div className="ml-auto flex max-w-[85%] flex-col items-end gap-2">
      {files.length > 0 && (
        <div className="flex flex-wrap justify-end gap-2">
          {files.map((file, index) =>
            file.mediaType.startsWith("image/") ? (
              <Image
                key={index}
                src={file.url}
                alt={file.filename ?? "Imagen adjunta"}
                width={160}
                height={160}
                unoptimized
                className="size-40 rounded-2xl object-cover"
              />
            ) : (
              <span
                key={index}
                className="flex max-w-60 items-center gap-2 rounded-xl bg-muted px-3 py-2 text-sm"
              >
                <FileTextIcon className="size-4 shrink-0 text-muted-foreground" />
                <span className="truncate">{file.filename}</span>
              </span>
            )
          )}
        </div>
      )}
      {text && (
        <p className="rounded-2xl bg-muted px-4 py-2.5 whitespace-pre-wrap">
          {text}
        </p>
      )}
    </div>
  )
}
