import {
  type OAuthClientInformation,
  type OAuthClientMetadata,
  type OAuthClientProvider,
  type OAuthTokens,
  auth
} from "@ai-sdk/mcp"
import "server-only"
import { SITE } from "@/config/site"
import { LOCAL_MODELS_ENABLED } from "@/libs/ai/providers"
import type { Json } from "@/libs/supabase/database.types"
import { createClient } from "@/libs/supabase/server"
import { appReturnOfRequest, appState } from "./app-return"
import { findConnector } from "./catalog"
import { guardedFetch } from "./network-guard"
import { registeredClient } from "./oauth-clients"
import { checkUrl } from "./url-guard"

/*
 * Iniciar sesión en un servidor MCP con OAuth 2.1 (el estándar de MCP). El
 * SDK hace el protocolo (descubrir el servidor de autorización, registrarse,
 * PKCE, cambiar el código por tokens, renovarlos); aquí solo se guarda cada
 * cosa en la tabla `mcp_oauth` de la persona.
 *
 * 1. `startOAuth` → la dirección donde la persona inicia sesión.
 * 2. El servicio vuelve a /api/mcp/oauth/callback → `finishOAuth`.
 * 3. Al usar la conexión, `createOAuthProvider` da los tokens (y los renueva).
 */

type OAuthRow = {
  client_information: Json | null
  tokens: Json | null
  code_verifier: string | null
  state: string | null
}

const REDIRECT_URL = `${SITE.site.url}${SITE.routes.api.mcpOAuthCallback}`

export interface OAuthConnection {
  id: string
  url: string
  catalogId: string | null
}

/**
 * Lee y guarda en `mcp_oauth`. `authorizationUrl` queda con la dirección de
 * inicio de sesión. `appReturn`: empezado desde la app, adónde vuelve.
 */
export function createOAuthProvider(
  connection: OAuthConnection,
  appReturn: string | null = null
) {
  const connector = findConnector(connection.catalogId)
  const registered = connector?.client
    ? registeredClient(connector.client)
    : null
  let row: OAuthRow | null = null
  let authorizationUrl: URL | null = null

  async function load(): Promise<OAuthRow> {
    if (row) return row
    const supabase = await createClient()
    const { data } = await supabase
      .from("mcp_oauth")
      .select("client_information, tokens, code_verifier, state")
      .eq("connection_id", connection.id)
      .maybeSingle()
    row = data ?? {
      client_information: null,
      tokens: null,
      code_verifier: null,
      state: null
    }
    return row
  }

  async function save(changes: Partial<OAuthRow>) {
    row = { ...(await load()), ...changes }
    const supabase = await createClient()
    await supabase.from("mcp_oauth").upsert({
      connection_id: connection.id,
      ...changes,
      updated_at: new Date().toISOString()
    })
  }

  const provider: OAuthClientProvider = {
    get redirectUrl() {
      return REDIRECT_URL
    },

    get clientMetadata(): OAuthClientMetadata {
      return {
        client_name: SITE.brand.name,
        client_uri: SITE.site.url,
        redirect_uris: [REDIRECT_URL],
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: registered ? "client_secret_post" : "none",
        ...(connector?.scopes ? { scope: connector.scopes.join(" ") } : {})
      }
    },

    async clientInformation() {
      if (registered) return registered
      const info = (await load()).client_information
      return (info ?? undefined) as OAuthClientInformation | undefined
    },

    isClientInformationDynamicallyRegistered: () => !registered,

    async saveClientInformation(info) {
      await save({ client_information: info as unknown as Json })
    },

    async tokens() {
      const tokens = (await load()).tokens
      return (tokens ?? undefined) as OAuthTokens | undefined
    },

    async saveTokens(tokens) {
      // Con tokens nuevos ya no hace falta el verificador ni el `state`.
      await save({
        tokens: tokens as unknown as Json,
        code_verifier: null,
        state: null
      })
    },

    async saveCodeVerifier(verifier) {
      await save({ code_verifier: verifier })
    },

    async codeVerifier() {
      const verifier = (await load()).code_verifier
      if (!verifier) throw new Error("Falta el verificador de la sesión.")
      return verifier
    },

    state: () => (appReturn ? appState(appReturn) : crypto.randomUUID()),

    async saveState(state) {
      await save({ state })
    },

    async storedState() {
      return (await load()).state ?? undefined
    },

    redirectToAuthorization(url) {
      authorizationUrl = url
    },

    async invalidateCredentials(scope) {
      if (scope === "all" || scope === "tokens") await save({ tokens: null })
      if (scope === "all" || scope === "client") {
        await save({ client_information: null })
      }
      if (scope === "all" || scope === "verifier") {
        await save({ code_verifier: null })
      }
    },

    // Los servidores de autorización también deben ser públicos y https.
    validateAuthorizationServerURL(_serverUrl, authorizationServerUrl) {
      const problem = checkUrl(
        String(authorizationServerUrl),
        LOCAL_MODELS_ENABLED
      )
      if (problem) throw new Error(problem)
    }
  }

  return {
    provider,
    authorizationUrl: () => authorizationUrl
  }
}

/**
 * Devuelve la dirección donde la persona autoriza, o `null` si ya tenía sesión
 * válida.
 */
export async function startOAuth(connection: OAuthConnection) {
  const { provider, authorizationUrl } = createOAuthProvider(
    connection,
    await appReturnOfRequest()
  )
  const result = await auth(provider, {
    serverUrl: connection.url,
    fetchFn: guardedFetch
  })
  if (result === "AUTHORIZED") return null
  return authorizationUrl()
}

/** Termina el inicio de sesión: cambia el código del servicio por tokens. */
export async function finishOAuth(
  connection: OAuthConnection,
  code: string,
  state: string
) {
  const { provider } = createOAuthProvider(connection)
  await auth(provider, {
    serverUrl: connection.url,
    authorizationCode: code,
    callbackState: state,
    fetchFn: guardedFetch
  })
}
