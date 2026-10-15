import { describe, expect, it } from "vitest"
import {
  appleString,
  keysCommand,
  macKeyScript,
  mediaCommand,
  parseDesktopEntry,
  parseMacWindows,
  parsePmsetBattery,
  parseWmctrl,
  powerCommand,
  settingsTarget,
  volumeCommand,
  xdotoolKeys
} from "./pc-commands"

describe("atajos", () => {
  it("en Linux usa los nombres de X11", () => {
    expect(xdotoolKeys("ctrl+shift+t")).toBe("ctrl+shift+t")
    expect(xdotoolKeys("enter")).toBe("Return")
    expect(xdotoolKeys("alt+tab")).toBe("alt+Tab")
    expect(xdotoolKeys("f5")).toBe("F5")
    expect(xdotoolKeys("pagedown")).toBe("Next")
  })

  it("en Mac, ctrl es Comando y las teclas especiales van por código", () => {
    expect(macKeyScript("ctrl+s")).toContain(
      'keystroke "s" using {command down}'
    )
    expect(macKeyScript("enter")).toContain("key code 36")
    expect(macKeyScript("shift+f5", 3)).toContain(
      "key code 96 using {shift down}"
    )
    expect(macKeyScript("shift+f5", 3)).toContain("repeat 3 times")
  })

  it("no acepta teclas fuera de la lista ni alt+f4", () => {
    expect(() => xdotoolKeys("super+l")).toThrow(/No conozco/)
    expect(() => macKeyScript("alt+f4")).toThrow(/pc_close_window/)
    expect(() => keysCommand("linux", "ctrl+;", 1)).toThrow(/No conozco/)
  })

  it("repite en xdotool con pausa", () => {
    expect(keysCommand("linux", "down", 4)).toEqual({
      file: "xdotool",
      args: [
        "key",
        "--clearmodifiers",
        "--repeat",
        "4",
        "--delay",
        "60",
        "Down"
      ]
    })
  })
})

describe("AppleScript", () => {
  it("escapa comillas, barras y saltos de línea", () => {
    expect(appleString('Mi "app"\\x\notra')).toBe('"Mi \\"app\\"\\\\x otra"')
  })
})

describe("sonido y energía", () => {
  it("volumen en pasos de 2 % y exacto", () => {
    expect(mediaCommand("linux", "volume_up", 5).args).toEqual([
      "set-sink-volume",
      "@DEFAULT_SINK@",
      "+10%"
    ])
    expect(mediaCommand("darwin", "volume_down", 2).args[1]).toContain("- 4")
    expect(volumeCommand("linux", 140).args[2]).toBe("100%")
    expect(volumeCommand("darwin", 35).args[1]).toBe(
      "set volume output volume 35"
    )
  })

  it("música con playerctl en Linux y con la app en Mac", () => {
    expect(mediaCommand("linux", "next")).toEqual({
      file: "playerctl",
      args: ["next"]
    })
    expect(mediaCommand("darwin", "play_pause").args[1]).toContain("Spotify")
  })

  it("apagar y suspender", () => {
    expect(powerCommand("linux", "shutdown")).toEqual({
      file: "systemctl",
      args: ["poweroff"]
    })
    expect(powerCommand("darwin", "sleep")).toEqual({
      file: "pmset",
      args: ["sleepnow"]
    })
    expect(powerCommand("darwin", "restart").args[1]).toContain("restart")
  })
})

describe("ventanas y apps", () => {
  it("lee wmctrl sin paneles ni ventanas sin título", () => {
    const out = [
      "0x02a00007  0 4242   pc Documento - LibreOffice Writer",
      "0x01e00003 -1 1100   pc Escritorio",
      "0x03000001  1 5050   pc ",
      "0x03400004  1 5151   pc Mozilla Firefox"
    ].join("\n")
    const names: Record<number, string> = {
      4242: "soffice.bin",
      5151: "firefox"
    }
    expect(parseWmctrl(out, (pid) => names[pid] ?? "")).toEqual([
      {
        id: "0x02a00007",
        app: "soffice.bin",
        title: "Documento - LibreOffice Writer"
      },
      { id: "0x03400004", app: "firefox", title: "Mozilla Firefox" }
    ])
  })

  it("lee las ventanas de Mac", () => {
    expect(parseMacWindows("Safari\u001fApple\nFinder\u001f\n\n")).toEqual([
      { id: "Safari", app: "Safari", title: "Apple" },
      { id: "Finder", app: "Finder", title: "" }
    ])
  })

  it("lee un .desktop con nombre en español y salta los escondidos", () => {
    const entry =
      "[Desktop Entry]\nType=Application\nName=Calculator\nName[es]=Calculadora\nExec=gnome-calculator\n\n[Desktop Action new]\nName=New"
    expect(parseDesktopEntry(entry)).toEqual({ name: "Calculadora" })
    expect(
      parseDesktopEntry("[Desktop Entry]\nName=X\nNoDisplay=true")
    ).toBeNull()
    expect(parseDesktopEntry("[Desktop Entry]\nType=Link\nName=X")).toBeNull()
  })

  it("lee la batería de pmset", () => {
    expect(
      parsePmsetBattery(
        "Now drawing from 'Battery Power'\n -InternalBattery-0 (id=1)\t83%; discharging"
      )
    ).toBe(83)
    expect(parsePmsetBattery("Now drawing from 'AC Power'")).toBeNull()
  })
})

describe("configuración", () => {
  it("abre la página de cada sistema", () => {
    expect(settingsTarget("darwin", "bluetooth")).toEqual({
      url: "x-apple.systempreferences:com.apple.BluetoothSettings"
    })
    expect(settingsTarget("linux", "sonido")).toEqual({
      command: { file: "gnome-control-center", args: ["sound"] }
    })
    expect(settingsTarget("linux", "actualizaciones")).toEqual({
      command: { file: "gnome-software", args: ["--mode=updates"] }
    })
  })
})
