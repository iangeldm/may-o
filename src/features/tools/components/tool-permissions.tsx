"use client"

import { useState } from "react"
import { ShieldCheckIcon, XIcon } from "lucide-react"
import { formatRelativeDate } from "@/libs/format"
import { revokeToolPermission } from "../actions/revoke-tool-permission"
import { connectionKey, toolLabel } from "../libs/tool-names"
import type { Connection, ToolPermission } from "../types"

/**
 * "Permisos": las herramientas que la persona dejó permitidas siempre desde
 * el chat ("Sí, siempre"). Quitar una hace que vuelva a pedir permiso.
 */
export function ToolPermissions({
  permissions,
  connections
}: {
  permissions: ToolPermission[]
  connections: Connection[]
}) {
  const [items, setItems] = useState(permissions)
  const [lastInitial, setLastInitial] = useState(permissions)
  const [error, setError] = useState("")
  if (permissions !== lastInitial) {
    setLastInitial(permissions)
    setItems(permissions)
  }

  const names = connections.map((connection) => ({
    key: connectionKey(connection.name),
    name: connection.name
  }))

  async function revoke(tool: string) {
    const before = items
    setItems((current) => current.filter((item) => item.tool !== tool))
    const result = await revokeToolPermission(tool)
    if (result.error) {
      setItems(before)
      setError(result.error)
    } else setError("")
  }

  return (
    <section className="flex flex-col gap-3 rounded-[28px] bg-sidebar p-4 md:p-5">
      <div>
        <h2 className="font-heading text-base font-semibold">Permisos</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Herramientas que May-O usa sin preguntar porque respondiste “Sí,
          siempre”. Quítalas para que vuelva a pedir permiso.
        </p>
      </div>

      {items.length === 0 ? (
        <p className="rounded-2xl bg-background px-4 py-3 text-sm text-muted-foreground">
          Ninguna todavía.
        </p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {items.map((item) => (
            <li
              key={item.tool}
              className="flex items-center gap-3 rounded-2xl bg-background px-4 py-2.5"
            >
              <ShieldCheckIcon className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">
                  {toolLabel(item.tool, names)}
                </span>
                <span className="block text-xs text-muted-foreground">
                  Permitida {formatRelativeDate(item.createdAt)}
                </span>
              </span>
              <button
                type="button"
                onClick={() => revoke(item.tool)}
                className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <XIcon className="size-3.5" />
                Quitar
              </button>
            </li>
          ))}
        </ul>
      )}

      {error && <p className="text-xs text-destructive">{error}</p>}
    </section>
  )
}
