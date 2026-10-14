import { app, safeStorage } from "electron"
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import {
  type RemoteCredential,
  type RemoteInstanceSummary,
  validateRemoteInstance
} from "../src/libs/remote-instance"

/*
 * Tu servidor propio (`mayo serve`): Configuración → Instancia remota. El
 * token se cifra con `safeStorage` (DPAPI, Llavero, libsecret), como las
 * claves propias, en <userData>/remote-instance.json. La página nunca lo lee:
 * el servidor de Next local lo pide por el mismo puente de las claves
 * (ruta /remote) para hablar con el servidor.
 */

interface StoredRemote {
  url: string
  name: string
  /** El token cifrado (base64). */
  token: string
  hint: string
  updatedAt: string
}

export interface RemoteInstance {
  summary: () => RemoteInstanceSummary | null
  save: (input: unknown) => { ok: true } | { ok: false; error: string }
  remove: () => void
  /** La dirección y el token en claro, solo para el puente. */
  credential: () => RemoteCredential | null
}

export function createRemoteInstance(): RemoteInstance {
  const file = path.join(app.getPath("userData"), "remote-instance.json")
  let saved = read(file)

  return {
    summary: () =>
      saved && {
        url: saved.url,
        name: saved.name,
        tokenHint: saved.hint,
        updatedAt: saved.updatedAt
      },
    save(input) {
      const checked = validateRemoteInstance(
        input as Parameters<typeof validateRemoteInstance>[0],
        Boolean(saved)
      )
      if ("error" in checked) return { ok: false, error: checked.error }
      if (checked.token && !safeStorage.isEncryptionAvailable()) {
        return {
          ok: false,
          error:
            "Este equipo no tiene dónde cifrar el token (en Linux, instala gnome-keyring o KWallet)."
        }
      }
      saved = {
        url: checked.url,
        name: checked.name,
        token: checked.token
          ? safeStorage.encryptString(checked.token).toString("base64")
          : saved!.token,
        hint: checked.token ? checked.token.slice(-4) : saved!.hint,
        updatedAt: new Date().toISOString()
      }
      writeFileSync(file, JSON.stringify(saved, null, 2), { mode: 0o600 })
      return { ok: true }
    },
    remove() {
      saved = null
      if (existsSync(file)) rmSync(file, { force: true })
    },
    credential() {
      if (!saved) return null
      return {
        url: saved.url,
        name: saved.name,
        token: safeStorage.decryptString(Buffer.from(saved.token, "base64"))
      }
    }
  }
}

function read(file: string): StoredRemote | null {
  if (!existsSync(file)) return null
  try {
    const data = JSON.parse(readFileSync(file, "utf8")) as Partial<StoredRemote>
    return typeof data?.url === "string" && typeof data.token === "string"
      ? (data as StoredRemote)
      : null
  } catch {
    return null
  }
}
