/*
 * La instancia remota (tu `mayo serve`): sus tipos y la revisión antes de
 * cifrarla y guardarla (la usa electron/remote-instance.ts). La dirección se guarda sin la barra final ni
 * `/v1`, que es como la escribe la gente al copiarla de la guía.
 */

const TOKEN = /^mayo_[A-Za-z0-9_-]{16,200}$/

/** Lo que llega de Configuración → Instancia remota. */
export interface RemoteInstanceInput {
  url: string
  /** Vacío al editar: se queda el token guardado. */
  token?: string
  name?: string
}

/** Lo que la página ve de la instancia guardada (nunca el token). */
export interface RemoteInstanceSummary {
  url: string
  name: string
  /** Los últimos 4 caracteres del token. */
  tokenHint: string
  updatedAt: string
}

/** La instancia lista para llamarla (solo en el servidor local). */
export interface RemoteCredential {
  url: string
  token: string
  name: string
}

/**
 * La instancia lista para guardar, o el motivo. Sin `token` vale si ya hay
 * uno guardado (`hasToken`): se edita solo la dirección o el nombre.
 */
export function validateRemoteInstance(
  input: RemoteInstanceInput | null | undefined,
  hasToken = false
): { url: string; token: string | null; name: string } | { error: string } {
  const url = normalizeRemoteUrl(String(input?.url ?? ""))
  if (!url) {
    return {
      error:
        "Escribe la dirección de tu servidor, p. ej. https://mayo.tudominio.com"
    }
  }
  const token = String(input?.token ?? "").trim()
  if (!token && !hasToken) return { error: "Pega el token de tu servidor." }
  if (token && !TOKEN.test(token)) {
    return {
      error:
        "El token empieza con mayo_ (te lo da `mayo users add` o `mayo users token`)."
    }
  }
  const name =
    String(input?.name ?? "")
      .trim()
      .slice(0, 60) || new URL(url).host
  return { url, token: token || null, name }
}

/** «https://x.com/v1/» → «https://x.com»; `null` si no es http(s). */
export function normalizeRemoteUrl(raw: string): string | null {
  const text = raw.trim()
  if (!text || text.length > 500) return null
  let url: URL
  try {
    url = new URL(text)
  } catch {
    return null
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null
  // El token va en la cabecera: una dirección con usuario o clave es un error.
  if (url.username || url.password || url.search || url.hash) return null
  const pathname = url.pathname.replace(/\/+$/, "").replace(/\/v1$/, "")
  return `${url.protocol}//${url.host}${pathname}`
}
