import type { RemoteCredential } from "../types"

/*
 * Tu servidor guardado en este navegador (localStorage). A diferencia del
 * escritorio y el teléfono, la web no tiene dónde cifrar: el token queda en
 * claro en este navegador y cualquier script de esta página podría leerlo.
 * Por eso la pantalla lo avisa y no se ofrece en equipos compartidos.
 */

const KEY = "may-o.remote-instance"
const TOKEN = /^mayo_[A-Za-z0-9_-]{16,200}$/

/** La instancia guardada, o `null` (también si el navegador no deja guardar). */
export function readRemote(): RemoteCredential | null {
  try {
    const raw = window.localStorage.getItem(KEY)
    const data = raw ? (JSON.parse(raw) as RemoteCredential) : null
    return data?.url && data.token ? data : null
  } catch {
    return null
  }
}

/** Revisa y guarda (sin token nuevo, se queda el guardado). */
export function saveRemote(input: {
  url: string
  token?: string
  name?: string
}): { error?: string } {
  const saved = readRemote()
  const url = normalizeRemoteUrl(input.url)
  if (!url) {
    return {
      error:
        "Escribe la dirección de tu servidor, p. ej. https://mayo.tudominio.com"
    }
  }
  const token = (input.token ?? "").trim()
  if (!token && !saved) return { error: "Pega el token de tu servidor." }
  if (token && !TOKEN.test(token)) {
    return {
      error:
        "El token empieza con mayo_ (te lo da `mayo users add` o `mayo users token`)."
    }
  }
  const next: RemoteCredential = {
    url,
    token: token || saved!.token,
    name: (input.name ?? "").trim().slice(0, 60) || new URL(url).host
  }
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    return { error: "Este navegador no deja guardar datos del sitio." }
  }
  return {}
}

export function removeRemote() {
  try {
    window.localStorage.removeItem(KEY)
  } catch {
    // Sin almacenamiento no hay nada que quitar.
  }
}

/** Los últimos caracteres del token, para reconocerlo sin mostrarlo. */
export function tokenHint(token: string) {
  return token.slice(-4)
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
  if (url.username || url.password || url.search || url.hash) return null
  const pathname = url.pathname.replace(/\/+$/, "").replace(/\/v1$/, "")
  return `${url.protocol}//${url.host}${pathname}`
}

/**
 * Desde una página https el navegador bloquea llamar a un http que no sea
 * este mismo equipo (contenido mixto): hace falta HTTPS o un túnel.
 */
export function blockedByBrowser(url: string, pageProtocol: string) {
  if (pageProtocol !== "https:" || !url.startsWith("http:")) return false
  const host = new URL(url).hostname
  return !["localhost", "127.0.0.1", "[::1]"].includes(host)
}
