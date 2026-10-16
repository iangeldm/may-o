import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { accessToken, api } from "./account"
import { type CliConfig, dataDir, readConfig, writeConfig } from "./config"
import { listLocalModels, localBaseUrl } from "./models"
import { PROVIDERS, type Provider, findProvider } from "./providers"
import { providerKey } from "./secrets"

/*
 * La lista de modelos para /models: los de tu cuenta de May-O (GET
 * /api/models), los de cada clave propia y los de los servidores locales.
 * Las listas de las claves se guardan una hora en <home>/data/models-cache.json
 * (solo ids y nombres, nunca claves).
 *
 * Copia de apps/server/src/libs/ai/provider-models.ts (cómo se pide la lista
 * a cada proveedor), sin los precios ni el filtro de pago: con tu clave ves
 * todos sus modelos.
 */

export interface ModelEntry {
  /** "proveedor:modelo", lo que entiende resolveModel. */
  id: string
  name: string
  /** El nombre del proveedor que se muestra («Anthropic», «Ollama»…). */
  provider: string
  /** account: por May-O Server · key: tu clave · local: en tu equipo. */
  via: "account" | "key" | "local"
  free: boolean
  contextLength: number
  /** Dólares por millón de tokens, si el proveedor los publica (OpenRouter). */
  pricing?: { input: number; output: number }
}

export interface Catalog {
  models: ModelEntry[]
  /** Proveedores que no respondieron (nombre para mostrar). */
  failed: string[]
  signedIn: boolean
}

const TIMEOUT = 8000
const CACHE_MS = 60 * 60 * 1000

interface CacheFile {
  [provider: string]: { at: number; models: ModelEntry[] }
}

const cacheFile = () => path.join(dataDir(), "models-cache.json")

function readCache(): CacheFile {
  try {
    return existsSync(cacheFile())
      ? (JSON.parse(readFileSync(cacheFile(), "utf8")) as CacheFile)
      : {}
  } catch {
    return {}
  }
}

function writeCache(cache: CacheFile) {
  try {
    mkdirSync(dataDir(), { recursive: true })
    writeFileSync(cacheFile(), JSON.stringify(cache))
  } catch {
    // Sin caché no pasa nada: se pide otra vez.
  }
}

/** OpenRouter da dólares por token (texto): a dólares por millón. */
function perMillion(pricing?: { prompt?: string; completion?: string }) {
  const input = Number(pricing?.prompt)
  const output = Number(pricing?.completion)
  if (!Number.isFinite(input) || !Number.isFinite(output)) return undefined
  return { input: input * 1e6, output: output * 1e6 }
}

/**
 * Lo que sabemos de un modelo sin salir a la red: su ventana de contexto y su
 * precio, de la caché de /models (vacío si nunca la abriste con esa clave).
 */
export function cachedModel(id: string): ModelEntry | undefined {
  const provider = id.slice(0, id.indexOf(":"))
  return readCache()[provider]?.models.find((model) => model.id === id)
}

/** Todos los modelos a los que llegas. `refresh` ignora la caché. */
export async function loadCatalog(
  options: { refresh?: boolean; config?: CliConfig } = {}
): Promise<Catalog> {
  const config = options.config ?? readConfig()
  const cache = options.refresh ? {} : readCache()
  const failed: string[] = []
  const signedIn = Boolean(await accessToken().catch(() => null))

  const fromAccount = signedIn
    ? api<{ models: AccountModel[]; failed: string[] }>("/models")
        .then((data) => {
          failed.push(...(data.failed ?? []).map(providerName))
          return data.models.map(fromAccountModel)
        })
        .catch(() => {
          failed.push("Tu cuenta de May-O")
          return [] as ModelEntry[]
        })
    : Promise.resolve([] as ModelEntry[])

  const cloud = PROVIDERS.filter((provider) => provider.kind !== "local")
  const fromKeys = Promise.all(
    cloud.map(async (provider) => {
      const key = await providerKey(provider.id)
      if (!key) return []
      const cached = cache[provider.id]
      if (cached && Date.now() - cached.at < CACHE_MS) return cached.models
      try {
        const models = await listWithKey(provider, key)
        cache[provider.id] = { at: Date.now(), models }
        return models
      } catch {
        failed.push(provider.name)
        return cached?.models ?? []
      }
    })
  )

  const fromLocal = Promise.all(
    PROVIDERS.filter((provider) => provider.kind === "local").map(
      async (provider) => {
        // «Otro compatible» solo si lo configuraste: su dirección es genérica.
        if (provider.id === "custom" && !config.local?.custom) return []
        const ids = await listLocalModels(localBaseUrl(provider.id, config))
        return ids.map((id): ModelEntry => ({
          id: `${provider.id}:${id}`,
          name: id,
          provider: provider.name,
          via: "local",
          free: true,
          contextLength: 0
        }))
      }
    )
  )

  const [account, keys, local] = await Promise.all([
    fromAccount,
    fromKeys,
    fromLocal
  ])
  writeCache(cache)

  // Con tu clave y con la cuenta a la vez: gana la clave (no pasa por el servidor).
  const seen = new Set<string>()
  const models: ModelEntry[] = []
  for (const model of [...local.flat(), ...keys.flat(), ...account]) {
    if (seen.has(model.id)) continue
    seen.add(model.id)
    models.push(model)
  }
  return { models, failed, signedIn }
}

/** Solo los servidores locales que responden (para el inicio). */
export async function detectLocal(
  config: CliConfig = readConfig()
): Promise<{ provider: Provider; models: string[] }[]> {
  const found = await Promise.all(
    PROVIDERS.filter(
      (provider) => provider.kind === "local" && provider.id !== "custom"
    ).map(async (provider) => ({
      provider,
      models: await listLocalModels(localBaseUrl(provider.id, config))
    }))
  )
  return found.filter((item) => item.models.length > 0)
}

// --- Favoritos y recientes (config.json, sin secretos) -------------------------

export function toggleFavorite(id: string): string[] {
  const current = readConfig().favorites ?? []
  const next = current.includes(id)
    ? current.filter((item) => item !== id)
    : [...current, id]
  writeConfig({ favorites: next.length ? next : undefined })
  return next
}

/** Lo deja de modelo por defecto y primero en los recientes. */
export function rememberModel(id: string) {
  const recent = [id, ...(readConfig().recent ?? []).filter((x) => x !== id)]
  writeConfig({ model: id, recent: recent.slice(0, 8) })
}

// --- Cómo se pide la lista a cada proveedor -----------------------------------

interface AccountModel {
  id: string
  name: string
  provider: string
  source: string
  free?: boolean
  contextLength?: number
}

function fromAccountModel(model: AccountModel): ModelEntry {
  return {
    id: model.id,
    name: model.name,
    provider: model.provider,
    via: "account",
    free: Boolean(model.free),
    contextLength: model.contextLength ?? 0
  }
}

function providerName(id: string) {
  return findProvider(id)?.name ?? id
}

async function getJson<T>(url: string, headers: Record<string, string>) {
  const response = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(TIMEOUT)
  })
  if (!response.ok) throw new Error(String(response.status))
  return (await response.json()) as T
}

// Modelos que no son de chat.
const NOT_CHAT =
  /(audio|realtime|tts|whisper|transcribe|image|dall-e|embed|moderation|search|guard|ocr)/i

export async function listWithKey(
  provider: Provider,
  key: string
): Promise<ModelEntry[]> {
  const entry = (
    id: string,
    name: string,
    extra: Partial<ModelEntry> = {}
  ): ModelEntry => ({
    id: `${provider.id}:${id}`,
    name,
    provider: provider.name,
    via: "key",
    free: false,
    contextLength: 0,
    ...extra
  })

  switch (provider.id) {
    case "openrouter": {
      // Su lista es pública; con tu clave sirven también los de pago.
      const { data } = await getJson<{
        data: {
          id: string
          name: string
          context_length?: number
          pricing?: { prompt?: string; completion?: string }
          architecture?: { output_modalities?: string[] }
        }[]
      }>("https://openrouter.ai/api/v1/models", {})
      return data
        .filter((model) => {
          const outputs = model.architecture?.output_modalities ?? ["text"]
          return outputs.length === 1 && outputs[0] === "text"
        })
        .map((model) =>
          entry(model.id, model.name.replace(/\s*\(free\)$/i, "").trim(), {
            contextLength: model.context_length ?? 0,
            free:
              Number(model.pricing?.prompt ?? 1) === 0 &&
              Number(model.pricing?.completion ?? 1) === 0,
            pricing: perMillion(model.pricing)
          })
        )
    }
    case "anthropic": {
      const { data } = await getJson<{
        data: { id: string; display_name?: string }[]
      }>("https://api.anthropic.com/v1/models?limit=100", {
        "x-api-key": key,
        "anthropic-version": "2023-06-01"
      })
      return data.map((model) =>
        entry(model.id, model.display_name ?? model.id, {
          contextLength: 200_000
        })
      )
    }
    case "google": {
      const { models } = await getJson<{
        models: {
          name: string
          displayName?: string
          inputTokenLimit?: number
          supportedGenerationMethods?: string[]
        }[]
      }>(
        "https://generativelanguage.googleapis.com/v1beta/models?pageSize=200",
        { "x-goog-api-key": key }
      )
      return models
        .filter(
          (model) =>
            model.name.includes("gemini") &&
            (model.supportedGenerationMethods ?? []).includes(
              "generateContent"
            ) &&
            !/(tts|image|audio|embedding|live)/.test(model.name)
        )
        .map((model) => {
          const id = model.name.replace("models/", "")
          return entry(id, model.displayName ?? id, {
            contextLength: model.inputTokenLimit ?? 0
          })
        })
    }
    default: {
      const { data } = await getJson<{
        data: {
          id: string
          context_window?: number
          max_context_length?: number
        }[]
      }>(`${provider.baseUrl}/models`, { Authorization: `Bearer ${key}` })
      return data
        .filter((model) => !NOT_CHAT.test(model.id))
        .filter(
          (model) =>
            provider.id !== "openai" || /^(gpt-|o\d|chatgpt-)/.test(model.id)
        )
        .map((model) =>
          entry(model.id, model.id, {
            contextLength: model.context_window ?? model.max_context_length ?? 0
          })
        )
        .sort((a, b) => a.name.localeCompare(b.name))
    }
  }
}
