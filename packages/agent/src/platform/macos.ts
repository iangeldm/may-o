import { existsSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { folderAliases, runProgram } from "./exec"
import { posixKillTree, posixProcesses, posixShell } from "./posix"
import type { PlatformAdapter } from "./types"

/*
 * macOS: zsh, la Papelera del sistema (`/usr/bin/trash` desde macOS 15; antes,
 * el Finder) y «Películas» en vez de «Videos».
 */

// Lo que macOS necesita para seguir vivo.
const CRITICAL = new Set([
  "launchd",
  "kernel_task",
  "windowserver",
  "loginwindow",
  "finder",
  "dock",
  "systemuiserver",
  "coreaudiod"
])

export const macos: PlatformAdapter = {
  id: "macos",
  shell: posixShell("/bin/zsh"),
  killTree: posixKillTree,
  async trash(target) {
    if (existsSync("/usr/bin/trash")) {
      await runProgram("/usr/bin/trash", [target])
      return
    }
    // La ruta entra por una variable de entorno: nunca se arma AppleScript con ella.
    await runProgram(
      "osascript",
      [
        "-e",
        'tell application "Finder" to delete (POSIX file (system attribute "MAYO_TARGET"))'
      ],
      { MAYO_TARGET: target }
    )
  },
  processes: posixProcesses(CRITICAL),
  paths: {
    flavor: "posix",
    caseInsensitive: true,
    systemRoot: () => undefined,
    knownFolders: (home) =>
      folderAliases(home, { videos: path.posix.join(home, "Movies") })
  },
  async systemDetails() {
    const version = await runProgram("sw_vers", ["-productVersion"]).catch(
      () => ""
    )
    return {
      system: `macOS ${version.trim() || os.release()} (${os.arch()})`
    }
  }
}
