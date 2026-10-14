import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { serverDir, userRoot } from "./users"

/*
 * Las claves de proveedores de cada persona, cifradas en disco con
 * AES-256-GCM (AGENTS.md del motor, regla 7). La llave maestra viene de
 * `MAYO_SERVER_KEY` (32 bytes en base64; lo recomendado en Docker) o de
 * <home>/server/master.key, que se crea la primera vez (solo la dueña la lee).
 * Sin la llave maestra, keys.json no sirve de nada.
 */

interface Sealed {
  iv: string
  tag: string
  data: string
  hint: string
  updatedAt: string
}

let cached: Buffer | null = null

export function masterKey(): Buffer {
  if (cached) return cached
  const fromEnv = process.env.MAYO_SERVER_KEY
  if (fromEnv) {
    const key = Buffer.from(fromEnv, "base64")
    if (key.length !== 32) {
      throw new Error("MAYO_SERVER_KEY tiene que ser 32 bytes en base64.")
    }
    cached = key
    return key
  }
  const file = path.join(serverDir(), "master.key")
  if (!existsSync(file)) {
    mkdirSync(serverDir(), { recursive: true })
    writeFileSync(file, randomBytes(32).toString("base64"), { mode: 0o600 })
  }
  cached = Buffer.from(readFileSync(file, "utf8").trim(), "base64")
  return cached
}

/** Olvida la llave en memoria (pruebas). */
export function forgetMasterKey() {
  cached = null
}

export function seal(text: string): Omit<Sealed, "hint" | "updatedAt"> {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", masterKey(), iv)
  const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()])
  return {
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    data: data.toString("base64")
  }
}

export function open(sealed: Pick<Sealed, "iv" | "tag" | "data">): string {
  const decipher = createDecipheriv(
    "aes-256-gcm",
    masterKey(),
    Buffer.from(sealed.iv, "base64")
  )
  decipher.setAuthTag(Buffer.from(sealed.tag, "base64"))
  return Buffer.concat([
    decipher.update(Buffer.from(sealed.data, "base64")),
    decipher.final()
  ]).toString("utf8")
}

const keysFile = (userId: string) => path.join(userRoot(userId), "keys.json")

function readKeys(userId: string): Record<string, Sealed> {
  try {
    return existsSync(keysFile(userId))
      ? (JSON.parse(readFileSync(keysFile(userId), "utf8")) as Record<
          string,
          Sealed
        >)
      : {}
  } catch {
    return {}
  }
}

function writeKeys(userId: string, keys: Record<string, Sealed>) {
  mkdirSync(userRoot(userId), { recursive: true })
  writeFileSync(keysFile(userId), `${JSON.stringify(keys, null, 2)}\n`, {
    mode: 0o600
  })
}

export function setUserKey(userId: string, provider: string, apiKey: string) {
  const keys = readKeys(userId)
  keys[provider] = {
    ...seal(apiKey),
    hint: apiKey.length > 8 ? `…${apiKey.slice(-4)}` : "…",
    updatedAt: new Date().toISOString()
  }
  writeKeys(userId, keys)
}

export function removeUserKey(userId: string, provider: string) {
  const keys = readKeys(userId)
  delete keys[provider]
  writeKeys(userId, keys)
}

export function userKey(userId: string, provider: string): string | null {
  const sealed = readKeys(userId)[provider]
  if (!sealed) return null
  try {
    return open(sealed)
  } catch {
    // Otra llave maestra: la clave ya no se puede leer.
    return null
  }
}

/** Lo que la persona ve de sus claves (nunca la clave). */
export function userKeySummaries(userId: string) {
  return Object.entries(readKeys(userId)).map(([provider, sealed]) => ({
    provider,
    hint: sealed.hint,
    updatedAt: sealed.updatedAt
  }))
}
