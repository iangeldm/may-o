// Copiado de may-o/src/libs/api/create-api.ts (scripts/sync-shared.mjs). No editar aquí.
/*
 * Un cliente pequeño para May-O Server (como axios): `api.get("/chats")`,
 * `api.post("/chats", { … })`… Pone la URL base y el token de la sesión,
 * manda y lee JSON, y si el servidor responde un error lanza `ApiError` con
 * su mensaje (en español). Es el mismo archivo en la web, el escritorio y la
 * app; cada uno crea su `api` con su token (web y escritorio: `./server.ts`,
 * de las cookies; app: `./index.ts`, del teléfono).
 */

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE"

interface ApiConfig {
  /** "https://may-o-server.vercel.app/api" (sin "/" final). */
  baseUrl: string
  /** Encabezados de cada petición (el token de la sesión). */
  getHeaders: () => Promise<Record<string, string>>
}

interface RequestOptions {
  /** `?q=hola` a partir de `{ q: "hola" }`. */
  query?: Record<string, string>
  headers?: Record<string, string>
}

/** El servidor respondió un error; `message` es lo que se muestra. */
class ApiError extends Error {
  override name = "ApiError"

  constructor(
    readonly status: number,
    message: string
  ) {
    super(message)
  }
}

const NETWORK_ERROR = "No pudimos conectar con el servidor. Intenta de nuevo."

export function createApi(config: ApiConfig) {
  async function request<T>(
    method: Method,
    path: string,
    body?: unknown,
    options: RequestOptions = {}
  ): Promise<T> {
    // A mano: el URLSearchParams de React Native no está completo.
    const query = options.query
      ? `?${Object.entries(options.query)
          .map(
            ([key, value]) =>
              `${encodeURIComponent(key)}=${encodeURIComponent(value)}`
          )
          .join("&")}`
      : ""
    const isForm = body instanceof FormData
    const headers = {
      ...(body !== undefined && !isForm
        ? { "Content-Type": "application/json" }
        : {}),
      ...(await config.getHeaders()),
      ...options.headers
    }

    const response = await fetch(`${config.baseUrl}${path}${query}`, {
      method,
      headers,
      body: isForm
        ? body
        : body === undefined
          ? undefined
          : JSON.stringify(body),
      cache: "no-store"
    }).catch(() => {
      throw new ApiError(0, NETWORK_ERROR)
    })

    const text = await response.text()
    const data = parse(text)
    if (!response.ok) {
      // Un `ActionResult` con `error` o el texto plano del servidor.
      const message =
        (data as { error?: unknown } | null)?.error ?? (text || NETWORK_ERROR)
      throw new ApiError(response.status, String(message))
    }
    return data as T
  }

  return {
    request,
    get: <T>(path: string, options?: RequestOptions) =>
      request<T>("GET", path, undefined, options),
    post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
      request<T>("POST", path, body ?? {}, options),
    put: <T>(path: string, body?: unknown, options?: RequestOptions) =>
      request<T>("PUT", path, body ?? {}, options),
    patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
      request<T>("PATCH", path, body ?? {}, options),
    delete: <T>(path: string, options?: RequestOptions) =>
      request<T>("DELETE", path, undefined, options)
  }
}

/**
 * Un error de la API como resultado: `{ error }` con el mensaje del servidor.
 * Se usa en `.catch(apiError)`; su tipo no cambia el de la llamada (todos sus
 * resultados ya traen `error?`).
 */
export function apiError(error: unknown): never {
  return {
    error: error instanceof Error ? error.message : NETWORK_ERROR
  } as never
}

/**
 * La URL de May-O Server (`EXPO_PUBLIC_API_URL`) sin "/" final; sin protocolo
 * se toma `https://`. Lanza si falta o no es una URL.
 */
export function readApiUrl(): string {
  const raw = process.env.EXPO_PUBLIC_API_URL?.trim()
  if (!raw) {
    throw new Error(
      "Falta EXPO_PUBLIC_API_URL: la dirección de May-O Server (p. ej. http://127.0.0.1:4000)."
    )
  }
  const url = (/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).replace(
    /\/+$/,
    ""
  )
  if (!URL.canParse(url)) {
    throw new Error(
      `EXPO_PUBLIC_API_URL no es una URL válida: "${raw}". Usa p. ej. http://127.0.0.1:4000`
    )
  }
  return url
}

/** JSON si se puede leer; si no, `null`. */
function parse(text: string): unknown {
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}
