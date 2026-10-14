import os from "node:os"
import path from "node:path"

/**
 * <userData> de Electron, desde el servidor local: Electron la pasa en
 * `MAYO_USER_DATA`; con `next dev`, la carpeta que Electron usa por nombre.
 */
export function userDataDir(): string {
  if (process.env.MAYO_USER_DATA) return process.env.MAYO_USER_DATA
  const home = os.homedir()
  const base =
    process.platform === "win32"
      ? (process.env.APPDATA ?? path.join(home, "AppData", "Roaming"))
      : process.platform === "darwin"
        ? path.join(home, "Library", "Application Support")
        : (process.env.XDG_CONFIG_HOME ?? path.join(home, ".config"))
  return path.join(base, "may-o-desktop")
}
