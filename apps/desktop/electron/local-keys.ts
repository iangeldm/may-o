import { app, safeStorage } from "electron"
import { randomBytes, timingSafeEqual } from "node:crypto"
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import http from "node:http"
import type { AddressInfo } from "node:net"
import path from "node:path"
import {
  type LocalKeyInput,
  type LocalKeySummary,
  validateLocalKey
} from "../src/libs/ai/local-providers"

/*
 * Las claves de IA propias de este equipo (Configuración → Proveedores en
 * este equipo): cifradas con `safeStorage` (DPAPI en Windows, Llavero en
 * macOS, libsecret en Linux) en <userData>/provider-keys.json. Nunca van a la
 * cuenta ni al server.
 *
 * El servidor de Next local (Work y la voz) las pide por un puente en
 * 127.0.0.1 con un token al azar que solo está en <userData>/key-bridge.json
 * (y se borra al salir): así funciona igual empaquetada y con `next dev`.
 */

interface StoredKey {
  /** La clave cifrada (base64); "" si el proveedor local no usa clave. */
  key: string
  hint: string
  baseUrl: string | null
  updatedAt: string
}

export interface LocalKeys {
  list: () => LocalKeySummary[]
  save: (input: unknown) => { ok: true } | { ok: false; error: string }
  remove: (provider: unknown) => void
  /**
   * Arranca el puente para el servidor local. `extra`: otras rutas GET que
   * el puente sirve con el mismo token (p. ej. /remote, la instancia remota).
   */
  startBridge: (extra?: Record<string, () => unknown>) => Promise<void>
  stopBridge: () => void
}

export function createLocalKeys(): LocalKeys {
  const file = path.join(app.getPath("userData"), "provider-keys.json")
  const bridgeFile = path.join(app.getPath("userData"), "key-bridge.json")
  let keys = read(file)
  let server: http.Server | null = null
  const token = randomBytes(32).toString("hex")

  function write() {
    writeFileSync(file, JSON.stringify(keys, null, 2), { mode: 0o600 })
  }

  /** Las claves en claro, solo para el puente. */
  function decrypted() {
    return Object.entries(keys).map(([provider, item]) => ({
      provider,
      apiKey: item.key
        ? safeStorage.decryptString(Buffer.from(item.key, "base64"))
        : "",
      baseUrl: item.baseUrl
    }))
  }

  return {
    list: () =>
      Object.entries(keys).map(([provider, item]) => ({
        provider,
        keyHint: item.hint,
        baseUrl: item.baseUrl,
        updatedAt: item.updatedAt
      })),
    save(input) {
      const checked = validateLocalKey(input as LocalKeyInput)
      if ("error" in checked) return { ok: false, error: checked.error }
      const { provider, apiKey, baseUrl } = checked
      if (apiKey && !safeStorage.isEncryptionAvailable()) {
        return {
          ok: false,
          error:
            "Este equipo no tiene dónde cifrar claves (en Linux, instala gnome-keyring o KWallet)."
        }
      }
      keys = {
        ...keys,
        [provider]: {
          key: apiKey
            ? safeStorage.encryptString(apiKey).toString("base64")
            : "",
          hint: apiKey.slice(-4),
          baseUrl,
          updatedAt: new Date().toISOString()
        }
      }
      write()
      return { ok: true }
    },
    remove(provider) {
      if (typeof provider !== "string" || !(provider in keys)) return
      keys = Object.fromEntries(
        Object.entries(keys).filter(([name]) => name !== provider)
      )
      write()
    },
    async startBridge(extra = {}) {
      if (server) return
      const routes: Record<string, () => unknown> = {
        ...extra,
        "/keys": decrypted
      }
      server = http.createServer((request, response) => {
        // Un navegador manda Origin: el puente es solo para el servidor local.
        const route = Object.hasOwn(routes, request.url ?? "")
          ? routes[request.url!]
          : undefined
        const allowed =
          request.method === "GET" &&
          route &&
          !request.headers.origin &&
          sameToken(request.headers.authorization, `Bearer ${token}`)
        if (!allowed) {
          response.writeHead(403).end()
          return
        }
        try {
          response
            .writeHead(200, {
              "Content-Type": "application/json",
              "Cache-Control": "no-store"
            })
            .end(JSON.stringify(route() ?? null))
        } catch {
          // Cambió el usuario del sistema o el Llavero: no se pueden leer.
          response.writeHead(500).end()
        }
      })
      await new Promise<void>((resolve) =>
        server!.listen(0, "127.0.0.1", () => resolve())
      )
      const { port } = server.address() as AddressInfo
      writeFileSync(bridgeFile, JSON.stringify({ port, token }), {
        mode: 0o600
      })
    },
    stopBridge() {
      server?.close()
      server = null
      if (existsSync(bridgeFile)) rmSync(bridgeFile, { force: true })
    }
  }
}

function sameToken(given: string | undefined, expected: string) {
  if (!given || given.length !== expected.length) return false
  return timingSafeEqual(Buffer.from(given), Buffer.from(expected))
}

function read(file: string): Record<string, StoredKey> {
  if (!existsSync(file)) return {}
  try {
    const data = JSON.parse(readFileSync(file, "utf8")) as unknown
    return data && typeof data === "object"
      ? (data as Record<string, StoredKey>)
      : {}
  } catch {
    return {}
  }
}
