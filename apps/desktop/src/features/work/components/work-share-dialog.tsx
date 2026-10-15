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
import { useActionData } from "@/hooks/use-action-data"
import { useCopy } from "@/hooks/use-copy"
import { formatShortDate } from "@/libs/format"
import { getWorkShare } from "../actions/get-work-share"
import { shareWorkThread } from "../actions/share-work-thread"
import { unshareWorkThread } from "../actions/unshare-work-thread"
import type { WorkShareLink } from "../types"

/**
 * Compartir una conversación de Work: sube una copia (Work vive en el equipo)
 * y da su enlace público. La copia no sigue a la conversación: se actualiza
 * a mano. Se monta solo al abrirlo (ahí pregunta si ya se comparte).
 */
export function WorkShareDialog({
  threadId,
  title,
  onClose
}: {
  threadId: string
  title: string
  onClose: () => void
}) {
  // En un objeto: `null` es "cargando" y `{ link: null }`, "no se comparte".
  const loadShare = useCallback(
    async () => ({ link: await getWorkShare(threadId) }),
    [threadId]
  )
  const { data, failed, setData } = useActionData(loadShare)
  const link: WorkShareLink | null = data?.link ?? null
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const { copied, copy } = useCopy()
  const url = link
    ? `${SITE.site.webUrl}${SITE.routes.share}/${link.shareId}`
    : ""

  async function upload() {
    setBusy(true)
    const result = await shareWorkThread(threadId)
    setBusy(false)
    setError(result.error ?? "")
    if (result.link) setData({ link: result.link })
  }

  async function stop() {
    setBusy(true)
    const result = await unshareWorkThread(threadId)
    setBusy(false)
    setError(result.error ?? "")
    if (!result.error) setData({ link: null })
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
          Se sube una copia de cómo está ahora: cualquiera con el enlace podrá
          leerla, sin iniciar sesión. Se ven los mensajes, el razonamiento, los
          artefactos y cada paso del agente (qué archivo editó, qué comando
          corrió), pero no lo que leyó ni lo que devolvieron. Las claves que
          aparezcan se tapan.
        </DialogDescription>

        {data === null && !failed && (
          <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
            <LoaderCircleIcon className="size-4 animate-spin" />
            Revisando…
          </p>
        )}
        {failed && (
          <p className="mt-4 text-sm text-destructive">
            No pudimos revisar si ya se comparte. Cierra y vuelve a abrir.
          </p>
        )}

        {link && (
          <>
            <div className="mt-5 flex items-center gap-2 rounded-xl bg-sidebar p-1.5 pl-3">
              <LinkIcon className="size-4 shrink-0 text-muted-foreground" />
              <input
                readOnly
                value={url}
                aria-label="Enlace para compartir"
                onFocus={(event) => event.target.select()}
                className="min-w-0 flex-1 bg-transparent text-sm outline-none"
              />
              <button
                type="button"
                onClick={() => copy(url)}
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
            {link.updatedAt && (
              <p className="mt-2 text-xs text-muted-foreground">
                Última copia: {formatShortDate(link.updatedAt)}. Lo que pase
                después no se ve hasta que la actualices.
              </p>
            )}
          </>
        )}

        {error && <p className="mt-3 text-sm text-destructive">{error}</p>}

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          {link ? (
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
          {data !== null && (
            <DialogButton
              tone={link ? undefined : "primary"}
              disabled={busy}
              onClick={upload}
              className="flex items-center gap-2"
            >
              {busy && <LoaderCircleIcon className="size-4 animate-spin" />}
              {link ? "Actualizar copia" : "Crear enlace"}
            </DialogButton>
          )}
          {link && (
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
