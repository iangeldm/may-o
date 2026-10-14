/*
 * Lo que viaja entre el escritorio y el servidor cuando el escritorio usa un
 * modelo a través del servidor (Work): las opciones de la llamada y cada parte
 * del stream, en JSON. JSON no sabe de bytes, URLs, fechas ni errores: aquí se
 * marcan para rehacerlos del otro lado. Copia en
 * may-o-desktop/src/libs/ai/wire.ts.
 */

/** Un valor listo para `JSON.stringify`. */
export function toWire(value: unknown): unknown {
  if (value instanceof Uint8Array) {
    return { $bytes: Buffer.from(value).toString("base64") }
  }
  if (value instanceof URL) return { $url: value.href }
  if (value instanceof Date) return { $date: value.toISOString() }
  if (value instanceof Error) return { $error: value.message }
  if (Array.isArray(value)) return value.map(toWire)
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, item]) => item !== undefined && typeof item !== "function")
        .map(([key, item]) => [key, toWire(item)])
    )
  }
  return value
}

/** Lo contrario de `toWire`. */
export function fromWire(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(fromWire)
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>
    if (typeof record.$bytes === "string") {
      return new Uint8Array(Buffer.from(record.$bytes, "base64"))
    }
    if (typeof record.$url === "string") return new URL(record.$url)
    if (typeof record.$date === "string") return new Date(record.$date)
    if (typeof record.$error === "string") return new Error(record.$error)
    return Object.fromEntries(
      Object.entries(record).map(([key, item]) => [key, fromWire(item)])
    )
  }
  return value
}
