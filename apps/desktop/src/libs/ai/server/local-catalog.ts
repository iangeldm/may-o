import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import path from "node:path"
import "server-only"
import type { LocalCredential } from "@/libs/ai/local-providers"
import type { ModelInfo } from "@/libs/ai/models"
import {
  MODELS_DEV_URL,
  findModelsDev,
  parseModelsDev
} from "@/libs/ai/models-dev"
import { type ProviderId, findProvider } from "@/libs/ai/providers"
import { userDataDir } from "@/libs/user-data"
import { readLocalCredentials } from "./local-credentials"

/*
 * Los modelos que Work y la voz pueden llamar desde este equipo: los de los
 * servidores locales (preguntando a su /models; Ollama y LM Studio se buscan
 * aunque no estén configurados) y los de las claves propias (del catálogo de
 * models.dev, guardado un día en <userData>/cache/ y usado viejo sin red).
 */

const DAY_MS = 86_400_000
const PROBE_MS = 1200
const FETCH_MS = 8000
// Se buscan solos: si están corriendo, sus modelos aparecen sin configurar nada.
const AUTO_DETECT: ProviderId[] = ["ollama", "lmstudio"]

let memory: { at: number; catalog: ReturnType<typeof parseModelsDev> } | null =
  null

export interface LocalModelList {
  models: ModelInfo[]
  /** Proveedores configurados que no respondieron. */
  failed: string[]
}

export async function listLocalModels(): Promise<LocalModelList> {
  const credentials = await readLocalCredentials()
  const configured = new Map(credentials.map((item) => [item.provider, item]))
  const local = [
    ...credentials.filter(
      (item) => findProvider(item.provider)?.kind === "local"
    ),
    ...AUTO_DETECT.filter((id) => !configured.has(id)).map((id) => ({
      provider: id,
      apiKey: "",
      baseUrl: findProvider(id)?.baseUrl ?? null,
      probe: true
    }))
  ]
  const cloud = credentials.filter(
    (item) => findProvider(item.provider)?.kind !== "local"
  )

  const failed: string[] = []
  const [fromServers, catalog] = await Promise.all([
    Promise.all(
      local.map((credential) =>
        serverModels(credential).catch(() => {
          if (!("probe" in credential)) failed.push(credential.provider)
          return []
        })
      )
    ),
    cloud.length > 0 ? modelsDevCatalog() : null
  ])
  const fromKeys = cloud.flatMap(
    (credential) => catalog?.get(credential.provider as ProviderId) ?? []
  )
  return {
    models: [...fromServers.flat(), ...fromKeys].map((model) => ({
      ...model,
      local: true
    })),
    failed
  }
}

/** Lo que models.dev sabe de un modelo ("openai:gpt-5"), si lo conoce. */
export async function modelsDevInfo(id: string): Promise<ModelInfo | null> {
  const catalog = await modelsDevCatalog().catch(() => null)
  return catalog ? findModelsDev(catalog, id) : null
}

/** GET <baseUrl>/models de un servidor compatible con OpenAI. */
async function serverModels(
  credential: LocalCredential & { probe?: boolean }
): Promise<ModelInfo[]> {
  const provider = findProvider(credential.provider)
  const base = credential.baseUrl ?? provider?.baseUrl
  if (!provider || !base) return []
  const response = await fetch(`${base.replace(/\/+$/, "")}/models`, {
    headers: credential.apiKey
      ? { Authorization: `Bearer ${credential.apiKey}` }
      : {},
    cache: "no-store",
    signal: AbortSignal.timeout(credential.probe ? PROBE_MS : FETCH_MS)
  })
  if (!response.ok) throw new Error(`${provider.name}: ${response.status}`)
  const { data = [] } = (await response.json()) as {
    data?: { id?: string }[]
  }
  return data
    .filter((item): item is { id: string } => typeof item.id === "string")
    .filter((item) => !/embed/i.test(item.id))
    .map((item) => ({
      id: `${provider.id}:${item.id}`,
      name: item.id,
      provider: provider.name,
      source: provider.id,
      contextLength: 0,
      vision: /vision|llava|vl\b|gemma3|qwen2\.5vl/i.test(item.id),
      reasoning: /r1|qwq|think|reason/i.test(item.id),
      // No lo dicen: se intenta y, si el modelo no sabe, responde sin herramientas.
      tools: true,
      free: true
    }))
}

/** models.dev: memoria → archivo de hoy → red → archivo viejo. */
async function modelsDevCatalog() {
  if (memory && Date.now() - memory.at < DAY_MS) return memory.catalog
  const file = path.join(userDataDir(), "cache", "models-dev.json")
  const fresh = (() => {
    try {
      return Date.now() - statSync(file).mtimeMs < DAY_MS
    } catch {
      return false
    }
  })()
  let raw: unknown = null
  if (fresh) raw = readJson(file)
  if (!raw) {
    raw = await fetch(MODELS_DEV_URL, { signal: AbortSignal.timeout(FETCH_MS) })
      .then((response) => (response.ok ? response.json() : null))
      .catch(() => null)
    if (raw) {
      mkdirSync(path.dirname(file), { recursive: true })
      writeFileSync(file, JSON.stringify(raw))
    } else {
      raw = readJson(file)
    }
  }
  const catalog = parseModelsDev(raw)
  // Vacío (sin red y sin archivo): se vuelve a intentar la próxima vez.
  if (catalog.size > 0) memory = { at: Date.now(), catalog }
  return catalog
}

function readJson(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, "utf8"))
  } catch {
    return null
  }
}
