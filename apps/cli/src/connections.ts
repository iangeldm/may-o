import { accessToken, readSession, signOut } from "./account"
import { listWithKey } from "./catalog"
import { type CliConfig, readConfig, writeConfig } from "./config"
import { listLocalModels, localBaseUrl } from "./models"
import { PROVIDERS, type Provider, findProvider } from "./providers"
import {
  ENV_KEYS,
  providerKeySource,
  removeSecret,
  saveSecret
} from "./secrets"

/*
 * Lo que muestra y hace /providers: con qué está conectado `mayo` (tu
 * cuenta, cada clave, cada servidor local) y cómo conectar, probar o quitar
 * cada uno. La TUI solo dibuja esto.
 */

export type ConnectionState =
  | { kind: "connected"; detail: string }
  | { kind: "missing" }
  | { kind: "offline"; detail: string }

export interface Connection {
  provider: Provider
  state: ConnectionState
}

/** El estado de cada proveedor. Los locales se sondean (2,5 s como mucho). */
export async function listConnections(
  config: CliConfig = readConfig()
): Promise<Connection[]> {
  return Promise.all(
    PROVIDERS.map(async (provider): Promise<Connection> => {
      if (provider.kind === "local") {
        const baseUrl = localBaseUrl(provider.id, config)
        const models = await listLocalModels(baseUrl)
        return {
          provider,
          state: models.length
            ? {
                kind: "connected",
                detail: `${models.length} modelo${models.length === 1 ? "" : "s"} en ${baseUrl}`
              }
            : { kind: "offline", detail: baseUrl }
        }
      }
      const source = await providerKeySource(provider.id)
      return {
        provider,
        state: source
          ? {
              kind: "connected",
              detail:
                source === "env"
                  ? `variable ${ENV_KEYS[provider.id]}`
                  : "clave en el llavero"
            }
          : { kind: "missing" }
      }
    })
  )
}

/** ¿Hay cuenta de May-O? (sin pedir nada a la red si no hay sesión). */
export async function accountState(): Promise<ConnectionState> {
  if (!(await readSession())) return { kind: "missing" }
  return (await accessToken().catch(() => null))
    ? { kind: "connected", detail: "sesión en el llavero" }
    : { kind: "offline", detail: "la sesión venció: vuelve a entrar" }
}

/** Guarda la clave y la prueba pidiendo la lista de modelos. */
export async function connectKey(
  providerId: string,
  key: string
): Promise<{ models: number } | { error: string }> {
  const provider = findProvider(providerId)
  if (!provider) return { error: `No conozco «${providerId}».` }
  try {
    const models = await listWithKey(provider, key)
    await saveSecret(`key:${provider.id}`, key)
    return { models: models.length }
  } catch (error) {
    const status = (error as Error).message
    return {
      error:
        status === "401" || status === "403"
          ? `${provider.name} rechazó la clave. Revísala en ${provider.keyUrl ?? "su consola"}.`
          : `No pudimos hablar con ${provider.name} (${status}). La clave no se guardó.`
    }
  }
}

/** Guarda la dirección de un servidor local si responde. */
export async function connectLocal(
  providerId: string,
  rawUrl: string
): Promise<{ models: string[] } | { error: string }> {
  const provider = findProvider(providerId)
  if (!provider || provider.kind !== "local")
    return { error: `«${providerId}» no es un servidor local.` }
  const baseUrl = (rawUrl.trim() || provider.baseUrl).replace(/\/+$/, "")
  const models = await listLocalModels(baseUrl)
  if (models.length === 0) {
    return {
      error: `${provider.name} no responde en ${baseUrl}. Ábrelo, carga un modelo y vuelve a probar.`
    }
  }
  const local = { ...readConfig().local }
  if (baseUrl !== provider.baseUrl) local[provider.id] = { baseUrl }
  else delete local[provider.id]
  writeConfig({ local: Object.keys(local).length ? local : undefined })
  return { models }
}

/** Quita la clave del llavero (las variables de entorno no se pueden quitar desde aquí). */
export async function disconnect(providerId: string) {
  if (providerId === "account") return signOut()
  const provider = findProvider(providerId)
  if (provider?.kind === "local") {
    const local = { ...readConfig().local }
    delete local[providerId]
    writeConfig({ local: Object.keys(local).length ? local : undefined })
    return
  }
  await removeSecret(`key:${providerId}`)
}
