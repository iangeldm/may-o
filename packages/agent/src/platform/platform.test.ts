import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { killProcess } from "../tools/shell/system"
import { currentPlatform, detectPlatform, platformFor } from "./index"
import { parseUserDirs, trashFreedesktop } from "./linux"
import { parsePs } from "./posix"
import { windowsFolders } from "./windows"

describe("platform", () => {
  it("reconoce el sistema de Node", () => {
    expect(detectPlatform("win32")).toBe("windows")
    expect(detectPlatform("darwin")).toBe("macos")
    expect(detectPlatform("linux")).toBe("linux")
    expect(detectPlatform("freebsd")).toBe("linux")
    expect(currentPlatform().id).toBe(detectPlatform())
  })

  it("cada sistema arma su consola", () => {
    const win = platformFor("windows").shell
    expect(win.dialect).toBe("powershell")
    expect(win.detached).toBe(false)
    expect(win.args("dir")).toEqual(
      expect.arrayContaining(["-NoProfile", "-NonInteractive", "-Command"])
    )
    expect(win.args("dir").at(-1)).toMatch(/UTF8.*dir$/)
    for (const id of ["macos", "linux"] as const) {
      const shell = platformFor(id).shell
      expect(shell.dialect).toBe("posix")
      expect(shell.detached).toBe(true)
      expect(shell.args("ls -la")).toEqual(["-lc", "ls -la"])
    }
  })

  it("rutas: mayúsculas y carpeta del sistema", () => {
    expect(platformFor("windows").paths).toMatchObject({
      flavor: "windows",
      caseInsensitive: true
    })
    expect(platformFor("windows").paths.systemRoot()).toBeTruthy()
    expect(platformFor("macos").paths).toMatchObject({
      flavor: "posix",
      caseInsensitive: true
    })
    expect(platformFor("linux").paths).toMatchObject({
      flavor: "posix",
      caseInsensitive: false
    })
    expect(platformFor("linux").paths.systemRoot()).toBeUndefined()
  })

  it("Windows: las carpetas que OneDrive movió", () => {
    const folders = windowsFolders(
      "C:\\Users\\ana",
      "C:\\Users\\ana\\OneDrive",
      (item) => item.endsWith("OneDrive\\Desktop")
    )
    expect(folders.escritorio).toBe("C:\\Users\\ana\\OneDrive\\Desktop")
    expect(folders.documentos).toBe("C:\\Users\\ana\\Documents")
    expect(folders.descargas).toBe("C:\\Users\\ana\\Downloads")
    expect(folders.micarpeta).toBe("C:\\Users\\ana")
  })

  it("macOS: «videos» es Movies", () => {
    const folders = platformFor("macos").paths.knownFolders("/Users/ana")
    expect(folders.videos).toBe("/Users/ana/Movies")
    expect(folders.descargas).toBe("/Users/ana/Downloads")
  })

  it("Linux: lee xdg-user-dirs (un Linux en español)", () => {
    const text = [
      "# comentario",
      'XDG_DESKTOP_DIR="$HOME/Escritorio"',
      'XDG_DOWNLOAD_DIR="$HOME/Descargas"',
      'XDG_MUSIC_DIR="$HOME/"',
      'XDG_VIDEOS_DIR="/media/videos"',
      'XDG_TEMPLATES_DIR="$HOME/Plantillas"'
    ].join("\n")
    expect(parseUserDirs(text, "/home/ana")).toEqual({
      desktop: "/home/ana/Escritorio",
      downloads: "/home/ana/Descargas",
      videos: "/media/videos"
    })
  })

  it("lee la salida de ps", () => {
    const out = "  1   0.0  1024 /sbin/init\n 420 12.5 204800 node\nbasura\n"
    expect(parsePs(out)).toEqual([
      { pid: 1, name: "init", cpuPercent: 0, memoryMb: 1 },
      { pid: 420, name: "node", cpuPercent: 12.5, memoryMb: 200 }
    ])
  })

  it("no cierra procesos del sistema ni a May-O", async () => {
    await expect(
      platformFor("windows").processes.kill({ name: "lsass.exe" })
    ).rejects.toThrow(/parte de Windows/)
    await expect(killProcess({ pid: process.pid })).rejects.toThrow(/May-O/)
    await expect(killProcess({})).rejects.toThrow(/pid/)
  })
})

describe.skipIf(process.platform === "win32")(
  "Papelera de freedesktop (Linux sin gio)",
  () => {
    let dir = ""
    afterEach(async () => {
      if (dir) await rm(dir, { recursive: true, force: true })
    })

    it("mueve a Trash/files y deja su .trashinfo; no pisa nombres", async () => {
      dir = mkdtempSync(path.join(os.tmpdir(), "mayo-trash-"))
      const data = path.join(dir, "share")
      const file = path.join(dir, "mi nota.txt")
      writeFileSync(file, "hola")
      const first = await trashFreedesktop(file, data)
      expect(existsSync(file)).toBe(false)
      expect(first).toBe(path.join(data, "Trash", "files", "mi nota.txt"))
      const info = readFileSync(
        path.join(data, "Trash", "info", "mi nota.txt.trashinfo"),
        "utf8"
      )
      expect(info).toContain("[Trash Info]")
      expect(info).toContain(`Path=${file.replace(/ /g, "%20")}`)
      expect(info).toMatch(/DeletionDate=\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d/)

      writeFileSync(file, "otra")
      const second = await trashFreedesktop(file, data)
      expect(second).toBe(path.join(data, "Trash", "files", "mi nota.txt.2"))
    })
  }
)
