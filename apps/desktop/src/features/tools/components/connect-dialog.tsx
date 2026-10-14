"use client"

import { useState } from "react"
import { LoaderCircleIcon } from "lucide-react"
import { DialogButton } from "@/components/dialog-button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle
} from "@/components/ui/dialog"
import { SITE } from "@/config/site"
import type { CatalogConnector } from "@/libs/mcp/catalog"
import { connectCatalog } from "../actions/connect-catalog"

/** Con OAuth lleva a la página del servicio; sin clave conecta en el acto. */
export function ConnectDialog({
  connector,
  onClose
}: {
  /** `null` = cerrado. */
  connector: CatalogConnector | null
  onClose: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ error?: string; message?: string }>({})

  async function connect() {
    if (!connector) return
    setBusy(true)
    const response = await connectCatalog(connector.id)
    if (response.redirect) {
      // Se queda "conectando" mientras el navegador va al servicio.
      window.location.assign(response.redirect)
      return
    }
    setBusy(false)
    setResult({
      error: response.error ?? response.warning,
      message: response.message
    })
  }

  function close() {
    setResult({})
    setBusy(false)
    onClose()
  }

  const oauth = connector?.auth === "oauth"

  return (
    <Dialog
      open={connector !== null}
      onOpenChange={(open) => !open && close()}
    >
      <DialogContent className="gap-0 rounded-2xl p-6 sm:max-w-sm">
        <DialogTitle className="font-heading text-lg font-semibold">
          Conectar {connector?.name}
        </DialogTitle>
        <DialogDescription className="mt-2 text-sm leading-relaxed">
          {oauth
            ? `Te llevamos a ${connector?.name} para iniciar sesión y darle permiso a ${SITE.brand.name}. Al terminar, vuelves aquí automáticamente.`
            : `${connector?.name} es público: se conecta sin clave.`}
        </DialogDescription>
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          {connector?.description} Las herramientas que cambian algo te piden
          permiso antes de usarse.
        </p>

        {result.error && (
          <p className="mt-3 text-sm text-destructive">{result.error}</p>
        )}
        {result.message && (
          <p className="mt-3 text-sm text-success">{result.message}</p>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <DialogButton onClick={close}>
            {result.message ? "Listo" : "Cancelar"}
          </DialogButton>
          {!result.message && (
            <DialogButton
              tone="primary"
              disabled={busy}
              onClick={connect}
            >
              {busy && <LoaderCircleIcon className="size-4 animate-spin" />}
              {oauth ? `Iniciar sesión en ${connector?.name}` : "Conectar"}
            </DialogButton>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
