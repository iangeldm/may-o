/*
 * Las claves de los proveedores y la sesión de May-O, en el llavero del
 * sistema (Administrador de credenciales de Windows, Llavero de macOS,
 * libsecret en Linux) con @napi-rs/keyring. Nunca en config.json.
 *
 * Las variables de entorno de siempre (ANTHROPIC_API_KEY…) ganan: sirven en
 * un servidor sin llavero y en CI. `MAYO_NO_KEYRING=1` apaga el llavero
 * (pruebas): lo guardado vive solo en memoria.
 */

const SERVICE = "may-o-cli"

export const ENV_KEYS: Record<string, string> = {
  openrouter: "OPENROUTER_API_KEY",
  openai: "OPENAI_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
  google: "GOOGLE_GENERATIVE_AI_API_KEY",
  groq: "GROQ_API_KEY",
  deepseek: "DEEPSEEK_API_KEY",
  mistral: "MISTRAL_API_KEY",
  xai: "XAI_API_KEY"
}

interface Keyring {
  get(name: string): string | null
  set(name: string, value: string): void
  delete(name: string): void
}

const memory = new Map<string, string>()
const inMemory: Keyring = {
  get: (name) => memory.get(name) ?? null,
  set: (name, value) => void memory.set(name, value),
  delete: (name) => void memory.delete(name)
}

let keyring: Keyring | null = null
let keyringError: string | null = null

async function load(): Promise<Keyring> {
  if (keyring) return keyring
  if (process.env.MAYO_NO_KEYRING === "1") {
    keyring = inMemory
    return keyring
  }
  try {
    const { Entry } = await import("@napi-rs/keyring")
    keyring = {
      get: (name) => new Entry(SERVICE, name).getPassword() ?? null,
      set: (name, value) => new Entry(SERVICE, name).setPassword(value),
      delete: (name) => void new Entry(SERVICE, name).deletePassword()
    }
  } catch (error) {
    keyringError = (error as Error).message
    keyring = inMemory
  }
  return keyring
}

/** ¿Hay llavero de verdad? (`null` si sí; si no, por qué). */
export async function keyringProblem(): Promise<string | null> {
  const ring = await load()
  if (ring === inMemory) {
    return process.env.MAYO_NO_KEYRING === "1"
      ? "Apagado con MAYO_NO_KEYRING=1."
      : `Sin llavero: ${keyringError ?? "no disponible"}.`
  }
  try {
    ring.get("probe")
    return null
  } catch (error) {
    return `El llavero no responde: ${(error as Error).message}`
  }
}

export async function readSecret(name: string): Promise<string | null> {
  try {
    return (await load()).get(name)
  } catch {
    return null
  }
}

export async function saveSecret(name: string, value: string) {
  const ring = await load()
  if (ring === inMemory && process.env.MAYO_NO_KEYRING !== "1") {
    throw new Error(
      `No hay llavero en este equipo (${keyringError ?? "no disponible"}). Usa una variable de entorno.`
    )
  }
  ring.set(name, value)
}

export async function removeSecret(name: string) {
  try {
    ;(await load()).delete(name)
  } catch {
    // No estaba.
  }
}

/** La clave de un proveedor: la variable de entorno o la del llavero. */
export async function providerKey(provider: string): Promise<string | null> {
  const env = ENV_KEYS[provider]
  if (env && process.env[env]) return process.env[env]
  return readSecret(`key:${provider}`)
}

/** De dónde sale la clave (para doctor), sin mostrarla. */
export async function providerKeySource(
  provider: string
): Promise<"env" | "keyring" | null> {
  const env = ENV_KEYS[provider]
  if (env && process.env[env]) return "env"
  return (await readSecret(`key:${provider}`)) ? "keyring" : null
}
