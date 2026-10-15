"use client"

import { type KeyboardEvent, useState } from "react"
import Image from "next/image"
import type { FileUIPart } from "ai"
import {
  FileTextIcon,
  HistoryIcon,
  LoaderCircleIcon,
  PencilIcon
} from "lucide-react"
import { DialogButton } from "@/components/dialog-button"
import { DOWNLOAD_BUTTON, FileRow } from "@/components/file-row"
import { messageText } from "@/libs/ai/messages"
import { downloadBlob } from "@/libs/download"
import type { ChatMessage } from "../../types"
import { ActionButton, CopyButton, MessageActions } from "./message-actions"

/**
 * Tu mensaje: adjuntos encima, el texto a la derecha y, al pasar el mouse,
 * copiar, editar y la fecha. Editarlo borra lo que venía después y responde de nuevo.
 */
export function UserMessage({
  message,
  onEdit,
  onRewind
}: {
  message: ChatMessage
  /** No viene mientras la IA responde. */
  onEdit?: (text: string) => void
  /** «Volver aquí» (Work): quita desde aquí y vuelve los archivos. */
  onRewind?: () => void
}) {
  const files = message.parts.filter((part) => part.type === "file")
  const text = messageText(message)
  const [editing, setEditing] = useState(false)

  return (
    <div className="group/message ml-auto flex max-w-[85%] flex-col items-end gap-2">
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
              <FileCard
                key={index}
                file={file}
              />
            )
          )}
        </div>
      )}
      {editing && onEdit ? (
        <EditBox
          text={text}
          onCancel={() => setEditing(false)}
          onSave={(next) => {
            setEditing(false)
            onEdit(next)
          }}
        />
      ) : (
        text && (
          <p className="rounded-2xl bg-muted px-4 py-2.5 whitespace-pre-wrap">
            {text}
          </p>
        )
      )}
      {text && !editing && (
        <MessageActions
          createdAt={message.metadata?.createdAt}
          align="end"
        >
          <CopyButton text={text} />
          {onEdit && (
            <ActionButton
              label="Editar"
              onClick={() => setEditing(true)}
            >
              <PencilIcon className="size-4" />
            </ActionButton>
          )}
          {onRewind && (
            <ActionButton
              label="Volver aquí"
              onClick={onRewind}
            >
              <HistoryIcon className="size-4" />
            </ActionButton>
          )}
        </MessageActions>
      )}
    </div>
  )
}

/** Tu mensaje en edición. Enter envía, Shift + Enter hace otra línea y Esc cancela. */
function EditBox({
  text,
  onCancel,
  onSave
}: {
  text: string
  onCancel: () => void
  onSave: (text: string) => void
}) {
  const [value, setValue] = useState(text)
  const clean = value.trim()
  const canSave = clean !== "" && clean !== text.trim()

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Escape") {
      // Que no detenga también la respuesta ni cierre otra cosa.
      event.stopPropagation()
      onCancel()
    }
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault()
      if (canSave) onSave(clean)
    }
  }

  return (
    <div className="flex w-full min-w-[min(36rem,85vw)] flex-col gap-2 rounded-2xl bg-muted p-3">
      <textarea
        autoFocus
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={onKeyDown}
        onFocus={(event) => {
          // El cursor al final, listo para seguir escribiendo.
          const end = event.target.value.length
          event.target.setSelectionRange(end, end)
        }}
        aria-label="Editar mensaje"
        rows={Math.min(8, Math.max(2, value.split("\n").length))}
        className="w-full resize-none bg-transparent px-1 text-base leading-relaxed outline-none"
      />
      <div className="flex justify-end gap-2">
        <DialogButton onClick={onCancel}>Cancelar</DialogButton>
        <DialogButton
          tone="primary"
          disabled={!canSave}
          onClick={() => onSave(clean)}
        >
          Enviar
        </DialogButton>
      </div>
    </div>
  )
}

/** Un documento que enviaste: como los artefactos, con "Descargar" (no hay visor). */
function FileCard({ file }: { file: FileUIPart }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const name = file.filename ?? "archivo"

  async function download() {
    setSaving(true)
    setError("")
    try {
      // El enlace es de otro dominio (Storage): se baja y se guarda desde aquí.
      const response = await fetch(file.url)
      if (!response.ok) throw new Error()
      downloadBlob(await response.blob(), name)
    } catch {
      setError("No se pudo descargar. Recarga la página e intenta de nuevo.")
    }
    setSaving(false)
  }

  return (
    <FileRow
      icon={<FileTextIcon className="size-3.5" />}
      title={name}
      caption={`Documento · ${extensionOf(file)}`}
      error={error}
      className="w-xl max-w-full"
      action={
        <button
          type="button"
          onClick={download}
          disabled={saving}
          className={DOWNLOAD_BUTTON}
        >
          {saving && <LoaderCircleIcon className="size-3.5 animate-spin" />}
          Descargar
        </button>
      }
    />
  )
}

// "informe.pdf" → "PDF"; sin extensión, la del tipo ("application/pdf" → "PDF").
function extensionOf(file: FileUIPart): string {
  const fromName = file.filename?.split(".").at(-1)
  if (fromName && fromName !== file.filename) return fromName.toUpperCase()
  return (file.mediaType.split("/").at(-1) ?? "archivo").toUpperCase()
}
