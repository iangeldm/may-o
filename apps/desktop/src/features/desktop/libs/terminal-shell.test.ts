import { describe, expect, it } from "vitest"
import {
  OutputBuffer,
  clampSize,
  terminalEnv,
  terminalShell
} from "./terminal-shell"

describe("terminalShell", () => {
  it("Windows: PowerShell 7 del PATH, si no Windows PowerShell", () => {
    const env = { PATH: "C:\\a;C:\\Program Files\\PowerShell\\7\\" }
    expect(
      terminalShell("win32", env, (file) => file.includes("PowerShell\\7"))
    ).toEqual({
      file: "C:\\Program Files\\PowerShell\\7\\pwsh.exe",
      args: ["-NoLogo"],
      name: "pwsh"
    })
    expect(
      terminalShell("win32", { SystemRoot: "D:\\Win" }, () => false).file
    ).toBe("D:\\Win\\System32\\WindowsPowerShell\\v1.0\\powershell.exe")
  })

  it("macOS y Linux: $SHELL como login, o la de siempre", () => {
    expect(
      terminalShell("linux", { SHELL: "/usr/bin/fish" }, () => true)
    ).toEqual({ file: "/usr/bin/fish", args: ["-l"], name: "fish" })
    expect(terminalShell("darwin", {}, () => false).file).toBe("/bin/zsh")
    expect(
      terminalShell("linux", { SHELL: "/no/esta" }, () => false).file
    ).toBe("/bin/bash")
  })
})

describe("terminalEnv", () => {
  it("quita lo de Electron y del servidor local, y anuncia colores", () => {
    const env = terminalEnv({
      PATH: "x",
      ELECTRON_RUN_AS_NODE: "1",
      MAYO_USER_DATA: "y",
      NEXT_PUBLIC_API_URL: "z",
      HOME: "/h",
      VACIA: undefined
    })
    expect(env).toEqual({
      PATH: "x",
      HOME: "/h",
      TERM: "xterm-256color",
      COLORTERM: "truecolor",
      TERM_PROGRAM: "May-O"
    })
  })
})

describe("OutputBuffer", () => {
  it("guarda lo último hasta el tope", () => {
    const buffer = new OutputBuffer(10)
    buffer.push("12345")
    buffer.push("67890")
    buffer.push("ab")
    expect(buffer.text()).toBe("67890ab")
    buffer.push("x".repeat(25))
    expect(buffer.text()).toBe("x".repeat(10))
  })
})

describe("clampSize", () => {
  it("acota y da un tamaño por defecto", () => {
    expect(clampSize(0, 1000)).toEqual({ cols: 2, rows: 200 })
    expect(clampSize("a", Number.NaN)).toEqual({ cols: 80, rows: 24 })
    expect(clampSize(120.4, 30)).toEqual({ cols: 120, rows: 30 })
  })
})
