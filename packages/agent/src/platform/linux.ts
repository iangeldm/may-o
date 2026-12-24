import { existsSync, readFileSync } from "node:fs"
import { mkdir, rename, rm, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import {
  type FolderKind,
  folderAliases,
  isMissingProgram,
  runProgram
} from "./exec"
import { posixKillTree, posixProcesses, posixShell } from "./posix"
import type { PlatformAdapter } from "./types"

/*
 * Linux: bash, la Papelera de freedesktop (`gio trash` si está; en un
 * servidor o en Docker no hay GNOME, así que la escribimos nosotros) y las
 * carpetas de xdg-user-dirs («Escritorio», «Descargas» en un Linux en
 * español).
 */

// Lo que Linux necesita para seguir vivo.
const CRITICAL = new Set([
  "systemd",
  "init",
  "kthreadd",
  "xorg",
  "xwayland",
  "gnome-shell",
  "plasmashell",
  "kwin_wayland",
  "dbus-daemon",
  "sshd"
])

/**
 * La Papelera de freedesktop.org a mano: `files/<nombre>` + `info/<nombre>.trashinfo`.
 * El .trashinfo se crea primero y en exclusiva (así se reserva el nombre).
 */
export async function trashFreedesktop(
  target: string,
  dataHome: string = process.env.XDG_DATA_HOME ||
    path.join(os.homedir(), ".local", "share")
) {
  const absolute = path.resolve(target)
  const trash = path.join(dataHome, "Trash")
  await mkdir(path.join(trash, "files"), { recursive: true })
  await mkdir(path.join(trash, "info"), { recursive: true })
  const base = path.basename(absolute)
  const encoded = absolute.split("/").map(encodeURIComponent).join("/")
  const info = `[Trash Info]\nPath=${encoded}\nDeletionDate=${localStamp(new Date())}\n`
  for (let n = 1; n < 1000; n++) {
    const name = n === 1 ? base : `${base}.${n}`
    const infoFile = path.join(trash, "info", `${name}.trashinfo`)
    try {
      await writeFile(infoFile, info, { flag: "wx" })
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "EEXIST") continue
      throw error
    }
    try {
      await rename(absolute, path.join(trash, "files", name))
      return path.join(trash, "files", name)
    } catch (error) {
      await rm(infoFile, { force: true })
      if ((error as NodeJS.ErrnoException).code === "EXDEV") {
        throw new Error(
          "Está en otro disco que la Papelera: no lo puedo mandar allí.",
          { cause: error }
        )
      }
      throw error
    }
  }
  throw new Error("La Papelera tiene demasiados archivos con ese nombre.")
}

/** 2026-10-13T09:05:00 en hora local (lo que pide el formato). */
function localStamp(date: Date) {
  const two = (value: number) => String(value).padStart(2, "0")
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}T${two(date.getHours())}:${two(date.getMinutes())}:${two(date.getSeconds())}`
}

const XDG_KEYS: Record<string, FolderKind> = {
  XDG_DESKTOP_DIR: "desktop",
  XDG_DOCUMENTS_DIR: "documents",
  XDG_DOWNLOAD_DIR: "downloads",
  XDG_PICTURES_DIR: "pictures",
  XDG_MUSIC_DIR: "music",
  XDG_VIDEOS_DIR: "videos"
}

/** `~/.config/user-dirs.dirs` → las carpetas que la persona tiene de verdad. */
export function parseUserDirs(text: string, home: string) {
  const found: Partial<Record<FolderKind, string>> = {}
  for (const line of text.split("\n")) {
    const match = /^\s*(XDG_[A-Z]+_DIR)\s*=\s*"([^"]*)"/.exec(line)
    const kind = match && XDG_KEYS[match[1]]
    if (!kind) continue
    const value = match[2].replace(/^\$HOME(?=\/|$)/, home)
    const folder = path.posix.normalize(value).replace(/(.)\/+$/, "$1")
    // Apuntar a la carpeta personal quiere decir «no la tengo».
    if (path.posix.isAbsolute(folder) && folder !== home) found[kind] = folder
  }
  return found
}

function userDirs(home: string) {
  const config = process.env.XDG_CONFIG_HOME || path.join(home, ".config")
  const file = path.join(config, "user-dirs.dirs")
  try {
    return existsSync(file)
      ? parseUserDirs(readFileSync(file, "utf8"), home)
      : {}
  } catch {
    return {}
  }
}

function prettyName() {
  try {
    const text = readFileSync("/etc/os-release", "utf8")
    return /^PRETTY_NAME="?([^"\n]*)"?/m.exec(text)?.[1] ?? null
  } catch {
    return null
  }
}

export const linux: PlatformAdapter = {
  id: "linux",
  shell: posixShell("/bin/bash"),
  killTree: posixKillTree,
  async trash(target) {
    try {
      await runProgram("gio", ["trash", "--", target])
    } catch (error) {
      if (!isMissingProgram(error)) throw error
      await trashFreedesktop(target)
    }
  },
  processes: posixProcesses(CRITICAL),
  paths: {
    flavor: "posix",
    caseInsensitive: false,
    systemRoot: () => undefined,
    knownFolders: (home) => folderAliases(home, userDirs(home))
  },
  async systemDetails() {
    const name = prettyName() ?? `Linux ${os.release()}`
    return { system: `${name} (${os.arch()})` }
  }
}
