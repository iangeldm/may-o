"use client"

import { useState } from "react"
import { deleteConnection } from "../actions/delete-connection"
import { setConnectionApproval } from "../actions/set-connection-approval"
import { toggleConnection } from "../actions/toggle-connection"
import type { ApprovalMode, Connection } from "../types"

/**
 * Las conexiones de la página. Toma la lista nueva del servidor sin
 * `useEffect`; `toggle` y `setApproval` cambian la lista antes de guardar
 * y la devuelven si falla. Todas devuelven el error, si hubo.
 */
export function useConnectionList(initialConnections: Connection[]) {
  const [connections, setConnections] = useState(initialConnections)
  const [lastInitial, setLastInitial] = useState(initialConnections)
  if (initialConnections !== lastInitial) {
    setLastInitial(initialConnections)
    setConnections(initialConnections)
  }

  async function toggle(id: string, enabled: boolean) {
    return change(id, { enabled }, () => toggleConnection(id, enabled))
  }

  async function setApproval(id: string, approval: ApprovalMode) {
    return change(id, { approval }, () => setConnectionApproval(id, approval))
  }

  async function remove(id: string) {
    const { error } = await deleteConnection(id)
    if (error) return error
    setConnections((current) => current.filter((item) => item.id !== id))
  }

  /** Aplica el cambio en la lista, guarda y lo deshace si falla. */
  async function change(
    id: string,
    patch: Partial<Connection>,
    save: () => Promise<{ error?: string }>
  ) {
    const before = connections
    setConnections((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item))
    )
    const { error } = await save()
    if (error) {
      setConnections(before)
      return error
    }
  }

  return { connections, toggle, setApproval, remove }
}
