"use client"

import { PlugIcon, Trash2Icon } from "lucide-react"
import { SITE } from "@/config/site"
import { usesKey } from "@/libs/mcp/types"
import type { DraftServer } from "../../libs/draft"
import { Labeled, Segmented, TextInput } from "./inputs"

const AUTH_OPTIONS: { value: DraftServer["auth"]; label: string }[] = [
  { value: "none", label: "Sin clave" },
  { value: "bearer", label: "Token" },
  { value: "header", label: "Header" },
  { value: "oauth", label: "Iniciar sesión" }
]

interface ServerFieldsProps {
  server: DraftServer
  onChange: (patch: Partial<DraftServer>) => void
  onRemove: () => void
}

/**
 * Si pide clave: cómo se le pide a quien instale y la clave del autor (privada,
 * no se publica).
 */
export function ServerFields({
  server,
  onChange,
  onRemove
}: ServerFieldsProps) {
  return (
    <li className="flex flex-col gap-4 rounded-2xl bg-background p-5">
      <div className="flex items-center gap-2">
        <PlugIcon className="size-4 text-muted-foreground" />
        <p className="min-w-0 flex-1 truncate font-medium">
          {server.name || "Servidor sin nombre"}
        </p>
        <button
          type="button"
          onClick={onRemove}
          aria-label="Quitar este servidor"
          className="grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-destructive"
        >
          <Trash2Icon className="size-4" />
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
        <Labeled label="Nombre">
          <TextInput
            value={server.name}
            onChange={(event) => onChange({ name: event.target.value })}
            placeholder="Ej: DeepWiki"
            maxLength={SITE.limits.plugins.serverNameLength}
          />
        </Labeled>
        <Labeled label="Dirección">
          <TextInput
            type="url"
            value={server.url}
            onChange={(event) => onChange({ url: event.target.value })}
            placeholder="https://ejemplo.com/mcp"
            spellCheck={false}
          />
        </Labeled>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">
          Autenticación
        </span>
        <Segmented
          label="Autenticación"
          value={server.auth}
          options={AUTH_OPTIONS}
          onChange={(auth) => onChange({ auth })}
        />
      </div>

      {usesKey(server.auth) && (
        <>
          {server.auth === "header" && (
            <Labeled label="Nombre del header">
              <TextInput
                value={server.headerName}
                onChange={(event) =>
                  onChange({ headerName: event.target.value })
                }
                placeholder="X-Api-Key"
                spellCheck={false}
              />
            </Labeled>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Labeled
              label="Cómo se pide la clave"
              hint="Lo ve quien instale tu extensión."
            >
              <TextInput
                value={server.secretLabel}
                onChange={(event) =>
                  onChange({ secretLabel: event.target.value })
                }
                placeholder="Ej: Clave de DeepL"
                maxLength={SITE.limits.plugins.secretLabelLength}
              />
            </Labeled>
            <Labeled label="Dónde conseguirla (opcional)">
              <TextInput
                type="url"
                value={server.secretUrl}
                onChange={(event) =>
                  onChange({ secretUrl: event.target.value })
                }
                placeholder="https://…"
              />
            </Labeled>
          </div>
          <Labeled
            label="Tu clave"
            hint="Solo para usarlo en tu cuenta. No se publica ni aparece en el código. Déjala vacía para conservar la guardada."
          >
            <TextInput
              type="password"
              autoComplete="off"
              value={server.secret}
              onChange={(event) => onChange({ secret: event.target.value })}
            />
          </Labeled>
        </>
      )}
    </li>
  )
}
