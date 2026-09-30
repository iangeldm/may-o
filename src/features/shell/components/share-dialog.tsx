"use client"

import { useCallback, useState } from "react"
import { CheckIcon, CopyIcon, LinkIcon, LoaderCircleIcon } from "lucide-react"
import { DialogButton } from "@/components/dialog-button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle
} from "@/components/ui/dialog"
import { SITE } from "@/config/site"
import { getChatShare } from "@/features/chat/actions/get-chat-share"
import { shareChat } from "@/features/chat/actions/share-chat"
import { unshareChat } from "@/features/chat/actions/unshare-chat"
import { useActionData } from "@/hooks/use-action-data"

/**
 * Compartir una conversación por enlace: crearlo, copiarlo o cortarlo. Se
 * monta solo al abrirlo (ahí pregunta si ya tiene enlace).
 */
export function ShareDialog({
  chatId,
  title,
  onClose
}: {
  chatId: string
  title: string
  onClose: () => void
}) {
  // En un objeto: `null` es "cargando" y `{ id: null }`, "no se comparte".
  const loadShare = useCallback(
    async () => ({ id: await getChatShare(chatId) }),
    [chatId]
  )
  const { data, failed, setData } = useActionData(loadShare)
  const shareId = data?.id ?? null
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [copied, setCopied] = useState(false)
  const link = shareId
    ? `${window.location.origin}${SITE.routes.share}/${shareId}`
    : ""

  async function create() {
    setBusy(true)
    const result = await shareChat(chatId)
    setBusy(false)
    setError(result.error ?? "")
    if (result.shareId) setData({ id: result.shareId })
  }

  async function stop() {
    setBusy(true)
    const result = await unshareChat(chatId)
    setBusy(false)
    setError(result.error ?? "")
    if (!result.error) setData({ id: null })
  }

  function copy() {
    navigator.clipboard.writeText(link)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
    >
      <DialogContent className="gap-0 rounded-2xl p-6 sm:max-w-md">
        <DialogTitle className="font-heading text-lg font-semibold">
          Compartir “{title}”
        </DialogTitle>
        <DialogDescription className="mt-2 text-sm leading-relaxed">
          Cualquiera con el enlace podrá leerla, sin iniciar sesión, tal como
          esté (también lo que escribas después). Los adjuntos y lo que
          devolvieron las herramientas no se muestran.
        </DialogDescription>

        {data === null && !failed && <Loading />}
        {failed && (
          <p className="mt-4 text-sm text-destructive">
            No pudimos revisar si ya se comparte. Cierra y vuelve a abrir.
          </p>
        )}

        {shareId && (
          <div className="mt-5 flex items-center gap-2 rounded-xl bg-sidebar p-1.5 pl-3">
            <LinkIcon className="size-4 shrink-0 text-muted-foreground" />
            <input
              readOnly
              value={link}
              aria-label="Enlace para compartir"
              onFocus={(event) => event.target.select()}
              className="min-w-0 flex-1 bg-transparent text-sm outline-none"
            />
            <button
              type="button"
              onClick={copy}
              className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-foreground px-3 text-sm font-medium text-background transition hover:opacity-85"
            >
              {copied ? (
                <CheckIcon className="size-3.5" />
              ) : (
                <CopyIcon className="size-3.5" />
              )}
              {copied ? "Copiado" : "Copiar"}
            </button>
          </div>
        )}

        {error && <p className="mt-3 text-sm text-destructive">{error}</p>}

        <div className="mt-5 flex justify-end gap-2">
          {shareId ? (
            <DialogButton
              disabled={busy}
              onClick={stop}
              className="text-destructive"
            >
              Dejar de compartir
            </DialogButton>
          ) : (
            <DialogButton onClick={onClose}>Cancelar</DialogButton>
          )}
          {data !== null && !shareId && (
            <DialogButton
              tone="primary"
              disabled={busy}
              onClick={create}
              className="flex items-center gap-2"
            >
              {busy && <LoaderCircleIcon className="size-4 animate-spin" />}
              Crear enlace
            </DialogButton>
          )}
          {shareId && (
            <DialogButton
              tone="primary"
              onClick={onClose}
            >
              Listo
            </DialogButton>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function Loading() {
  return (
    <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
      <LoaderCircleIcon className="size-4 animate-spin" />
      Revisando…
    </p>
  )
}
