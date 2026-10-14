"use client"

import { useActionState, useState } from "react"
import { Field } from "@/components/form/field"
import { FormMessage } from "@/components/form/form-message"
import { SubmitButton } from "@/components/form/submit-button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle
} from "@/components/ui/dialog"
import { SITE } from "@/config/site"
import { usesKey } from "@/libs/mcp/types"
import { type ActionResult } from "@/types/action-result"
import { saveConnection } from "../actions/save-connection"
import type { ConnectionAuth } from "../types"

/** Lo que el editor muestra al abrirse. */
export interface ConnectionDraft {
  id: string | null
  name: string
  url: string
  authType: ConnectionAuth
  headerName: string
  /** Ya tiene una clave guardada ("…a1b2"). */
  secretHint: string | null
  /** Del catálogo: cómo se llama la clave y dónde conseguirla. */
  keyLabel?: string
  keyUrl?: string
}

const AUTH_OPTIONS: { value: ConnectionAuth; label: string }[] = [
  { value: "none", label: "Sin clave" },
  { value: "bearer", label: "Token (Bearer)" },
  { value: "header", label: "Header propio" },
  { value: "oauth", label: "Iniciar sesión" }
]

/** Al guardar, May-O se conecta y trae sus herramientas. */
export function ConnectionDialog({
  draft,
  onClose
}: {
  /** `null` = cerrado. */
  draft: ConnectionDraft | null
  onClose: () => void
}) {
  return (
    <Dialog
      open={draft !== null}
      onOpenChange={(open) => !open && onClose()}
    >
      <DialogContent className="max-h-[90dvh] gap-0 overflow-y-auto rounded-2xl p-6 sm:max-w-md">
        {draft && (
          <ConnectionForm
            key={draft.id ?? draft.url}
            draft={draft}
            onSaved={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function ConnectionForm({
  draft,
  onSaved
}: {
  draft: ConnectionDraft
  onSaved: () => void
}) {
  const [authType, setAuthType] = useState(draft.authType)
  const [result, formAction] = useActionState(
    async (previous: ActionResult, formData: FormData) => {
      const next = await saveConnection(draft.id, previous, formData)
      // Con OAuth, a iniciar sesión en el servicio (vuelve sola).
      if (next.redirect) {
        window.location.assign(next.redirect)
        return next
      }
      // Con aviso también se guardó: la fila muestra por qué no respondió.
      if (!next.error) onSaved()
      return next
    },
    {}
  )

  return (
    <form
      action={formAction}
      className="flex flex-col gap-4"
    >
      <div>
        <DialogTitle className="font-heading text-lg font-semibold">
          {draft.id ? "Editar conexión" : "Nueva conexión MCP"}
        </DialogTitle>
        <DialogDescription className="mt-1 text-sm leading-relaxed">
          Un servidor MCP le da herramientas a {SITE.brand.name}. Solo
          servidores remotos por https://.
        </DialogDescription>
      </div>

      <Field
        label="Nombre"
        name="name"
        defaultValue={result.fields?.name ?? draft.name}
        placeholder="Ej: DeepWiki"
        maxLength={SITE.limits.connections.nameLength}
        required
      />
      <Field
        label="Dirección del servidor"
        name="url"
        type="url"
        defaultValue={result.fields?.url ?? draft.url}
        placeholder="https://ejemplo.com/mcp"
        required
      />

      <fieldset className="flex flex-col gap-1.5">
        <legend className="pb-1.5 text-xs font-medium text-muted-foreground">
          Autenticación
        </legend>
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-sidebar p-1 sm:grid-cols-4">
          {AUTH_OPTIONS.map((option) => (
            <label
              key={option.value}
              className="cursor-pointer rounded-md px-2 py-1.5 text-center text-xs font-medium text-muted-foreground transition-colors has-checked:bg-background has-checked:text-foreground has-checked:shadow-xs"
            >
              <input
                type="radio"
                name="authType"
                value={option.value}
                checked={authType === option.value}
                onChange={() => setAuthType(option.value)}
                className="sr-only"
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>

      {authType === "header" && (
        <Field
          label="Nombre del header"
          name="headerName"
          defaultValue={result.fields?.headerName ?? draft.headerName}
          placeholder="X-Api-Key"
          required
        />
      )}
      {authType === "oauth" && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          Al guardar te llevamos al servicio para iniciar sesión. Sirve con los
          servidores que siguen el inicio de sesión del estándar MCP.
        </p>
      )}
      {usesKey(authType) && (
        <Field
          label={draft.keyLabel ?? "Clave"}
          name="secret"
          type="password"
          autoComplete="off"
          placeholder={
            draft.secretHint
              ? `Guardada (${draft.secretHint}). Deja vacío para conservarla.`
              : "Pega la clave"
          }
          hint={`Solo el servidor de ${SITE.brand.name} la usa; nunca vuelve al navegador.`}
        />
      )}
      {draft.keyUrl && usesKey(authType) && (
        <a
          href={draft.keyUrl}
          target="_blank"
          rel="noreferrer"
          className="-mt-2 text-xs font-medium underline underline-offset-4"
        >
          Dónde conseguir la clave
        </a>
      )}

      {result.error && <FormMessage result={result} />}
      <div className="flex justify-end">
        <SubmitButton>
          {authType === "oauth"
            ? "Guardar e iniciar sesión"
            : "Guardar y conectar"}
        </SubmitButton>
      </div>
    </form>
  )
}
