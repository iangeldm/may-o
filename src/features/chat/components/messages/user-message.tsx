"use client"

import { type KeyboardEvent, useState } from "react"
import Image from "next/image"
import type { FileUIPart } from "ai"
import { LoaderCircleIcon, PencilIcon } from "lucide-react"
import { DialogButton } from "@/components/dialog-button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle
} from "@/components/ui/dialog"
import { messageText } from "@/libs/ai/messages"
import type { ChatMessage } from "../../types"
import { ActionButton, CopyButton, MessageActions } from "./message-actions"

/**
 * Tu mensaje: adjuntos encima, el texto a la derecha y, al pasar el mouse,
 * copiar, editar y la fecha. Editarlo borra lo que venía después y responde de nuevo.
 */
export function UserMessage({
  message,
  onEdit
}: {
  message: ChatMessage
  /** No viene mientras la IA responde. */
  onEdit?: (text: string) => void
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

/**
 * Un documento que enviaste: su nombre y la extensión. Al tocarlo se abre un
 * cuadro para descargarlo (no hay visor).
 */
function FileCard({ file }: { file: FileUIPart }) {
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const name = file.filename ?? "archivo"
  const extension = extensionOf(file)

  async function download() {
    setSaving(true)
    setError("")
    try {
      // El enlace es de otro dominio (Storage): se baja y se guarda desde aquí.
      const response = await fetch(file.url)
      if (!response.ok) throw new Error()
      const url = URL.createObjectURL(await response.blob())
      const link = document.createElement("a")
      link.href = url
      link.download = name
      link.click()
      URL.revokeObjectURL(url)
      setOpen(false)
    } catch {
      setError("No se pudo descargar. Recarga la página e intenta de nuevo.")
    }
    setSaving(false)
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={name}
        className="flex h-28 w-32 flex-col justify-between rounded-xl bg-sidebar p-3 text-left transition-colors hover:bg-muted"
      >
        <span className="line-clamp-2 text-xs leading-snug font-medium break-all">
          {name}
        </span>
        <span className="w-fit rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
          {extension}
        </span>
      </button>

      <Dialog
        open={open}
        onOpenChange={setOpen}
      >
        <DialogContent className="gap-0 rounded-2xl p-6 sm:max-w-sm">
          <DialogTitle className="font-heading text-lg font-semibold break-all">
            {name}
          </DialogTitle>
          <DialogDescription className="mt-2 text-sm leading-relaxed">
            Archivo {extension} que enviaste en esta conversación. Descárgalo
            para abrirlo en tu equipo.
          </DialogDescription>
          {error && <p className="mt-2 text-sm text-destructive">{error}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <DialogButton onClick={() => setOpen(false)}>Cancelar</DialogButton>
            <DialogButton
              tone="primary"
              disabled={saving}
              onClick={download}
              className="flex items-center gap-2"
            >
              {saving && <LoaderCircleIcon className="size-4 animate-spin" />}
              Descargar
            </DialogButton>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

// "informe.pdf" → "PDF"; sin extensión, la del tipo ("application/pdf" → "PDF").
function extensionOf(file: FileUIPart): string {
  const fromName = file.filename?.split(".").at(-1)
  if (fromName && fromName !== file.filename) return fromName.toUpperCase()
  return (file.mediaType.split("/").at(-1) ?? "archivo").toUpperCase()
}
