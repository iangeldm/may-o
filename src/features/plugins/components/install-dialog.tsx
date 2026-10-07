"use client"

import { type FormEvent, useState } from "react"
import { ExternalLinkIcon, LoaderCircleIcon } from "lucide-react"
import { DialogButton } from "@/components/dialog-button"
import { FormMessage } from "@/components/form/form-message"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle
} from "@/components/ui/dialog"
import { SITE } from "@/config/site"
import { usesKey } from "@/libs/mcp/types"
import { type ActionResult } from "@/types/action-result"
import { installPlugin } from "../actions/install-plugin"
import type { PluginDetail } from "../types"
import { contentsLabel } from "./plugin-card"

/**
 * Dice qué se agrega a la cuenta y pide la clave de cada servidor MCP que la
 * necesita.
 */
export function InstallDialog({
  plugin,
  open,
  onOpenChange
}: {
  plugin: PluginDetail
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [result, setResult] = useState<ActionResult>({})
  const [installing, setInstalling] = useState(false)
  const needsKey = plugin.manifest.mcp.filter((server) => usesKey(server.auth))
  const updating = plugin.installed

  async function install(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const secrets = Object.fromEntries(
      needsKey.map((server) => [
        server.name,
        String(form.get(server.name) ?? "")
      ])
    )
    setInstalling(true)
    const next = await installPlugin(plugin.id, secrets)
    setInstalling(false)
    setResult(next)
    if (next.message) onOpenChange(false)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        setResult({})
        onOpenChange(value)
      }}
    >
      <DialogContent className="gap-0 rounded-2xl p-6 sm:max-w-md">
        <form onSubmit={install}>
          <DialogTitle className="font-heading text-lg font-semibold">
            {updating ? "Actualizar" : "Instalar"} {plugin.name}
          </DialogTitle>
          <DialogDescription className="mt-2 text-sm leading-relaxed">
            Se agregan a tu cuenta {contentsLabel(plugin)}. Sus comandos “/”
            funcionan al instante y sus servidores aparecen en Conexiones. Se
            quitan al desinstalar.
          </DialogDescription>

          {needsKey.length > 0 && (
            <div className="mt-5 flex flex-col gap-4">
              {needsKey.map((server) => (
                <label
                  key={server.name}
                  className="flex flex-col gap-1.5"
                >
                  <span className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
                    {server.secretLabel ?? `Clave de ${server.name}`}
                    {server.secretUrl && (
                      <a
                        href={server.secretUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1 text-foreground underline-offset-4 hover:underline"
                      >
                        Conseguirla
                        <ExternalLinkIcon className="size-3" />
                      </a>
                    )}
                  </span>
                  <input
                    name={server.name}
                    type="password"
                    autoComplete="off"
                    required
                    className="h-10 w-full rounded-lg bg-sidebar px-3 text-sm outline-none focus:bg-muted"
                  />
                </label>
              ))}
              <p className="text-xs text-muted-foreground">
                Las claves se guardan en tu cuenta y solo el servidor de{" "}
                {SITE.brand.name}
                las usa.
              </p>
            </div>
          )}

          {(result.error || result.warning) && (
            <div className="mt-4">
              <FormMessage result={result} />
            </div>
          )}

          <div className="mt-6 flex justify-end gap-2">
            <DialogButton onClick={() => onOpenChange(false)}>
              {result.warning ? "Cerrar" : "Cancelar"}
            </DialogButton>
            {!result.warning && (
              <DialogButton
                tone="primary"
                type="submit"
                disabled={installing}
                className="flex items-center gap-2"
              >
                {installing && (
                  <LoaderCircleIcon className="size-4 animate-spin" />
                )}
                {updating ? "Actualizar" : "Instalar"}
              </DialogButton>
            )}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
