import { describe, expect, it } from "vitest"
import {
  PageWatch,
  browserUserAgent,
  chromiumProfiles,
  devToolsEndpoint,
  isRisky,
  normalizeUrl,
  toPagePoint
} from "./browser-page"

describe("normalizeUrl", () => {
  it("agrega https y solo deja páginas web", () => {
    expect(normalizeUrl("wikipedia.org")).toBe("https://wikipedia.org/")
    expect(normalizeUrl(" http://a.co/x ")).toBe("http://a.co/x")
    expect(normalizeUrl("")).toBe("")
    expect(() => normalizeUrl("file:///C:/x")).toThrow(/http o https/)
    expect(() => normalizeUrl("javascript:alert(1)")).toThrow(/http o https/)
  })
})

describe("isRisky", () => {
  it("pagar, enviar o borrar piden confirmación; leer no", () => {
    expect(isRisky("Pagar ahora")).toBe(true)
    expect(isRisky("¿Eliminar este archivo?")).toBe(true)
    expect(isRisky("Ver más")).toBe(false)
  })
})

describe("browserUserAgent", () => {
  it("quita las marcas de Electron y de May-O", () => {
    expect(
      browserUserAgent(
        "Mozilla/5.0 Chrome/140.0 may-o-desktop/0.5.0 Electron/44.5.1 Safari/537.36"
      )
    ).toBe("Mozilla/5.0 Chrome/140.0 Safari/537.36")
  })
})

describe("PageWatch", () => {
  it("guarda la consola con su nivel y lo que falló", () => {
    const watch = new PageWatch()
    watch.onEvent("Runtime.consoleAPICalled", {
      type: "log",
      args: [
        { type: "string", value: "hola" },
        { type: "number", value: 2 }
      ]
    })
    watch.onEvent("Runtime.consoleAPICalled", {
      type: "warning",
      args: [{ type: "object", description: "Object" }]
    })
    watch.onEvent("Runtime.exceptionThrown", {
      exceptionDetails: {
        text: "Uncaught",
        url: "https://a.co/app.js",
        lineNumber: 9,
        exception: { description: "TypeError: x is undefined\n    at f" }
      }
    })
    watch.onEvent("Log.entryAdded", {
      entry: { level: "verbose", text: "ruido" }
    })
    watch.onEvent("Log.entryAdded", {
      entry: { level: "error", text: "404", url: "https://a.co/logo.png" }
    })
    expect(watch.console()).toEqual([
      { level: "log", text: "hola 2" },
      { level: "warning", text: "Object" },
      {
        level: "error",
        text: "TypeError: x is undefined (https://a.co/app.js:10)"
      },
      { level: "error", text: "404", source: "https://a.co/logo.png" }
    ])
    expect(watch.console({ errorsOnly: true, limit: 1 })).toEqual([
      { level: "error", text: "404", source: "https://a.co/logo.png" }
    ])
    watch.clearConsole()
    expect(watch.console()).toEqual([])
  })

  it("se queda con las últimas 100 líneas", () => {
    const watch = new PageWatch()
    for (let index = 0; index < 120; index++) {
      watch.onEvent("Runtime.consoleAPICalled", {
        type: "log",
        args: [{ type: "string", value: `línea ${index}` }]
      })
    }
    const lines = watch.console({ limit: 1000 })
    expect(lines).toHaveLength(100)
    expect(lines[0]?.text).toBe("línea 20")
  })

  it("acepta los avisos solos y deja pendientes los que preguntan", () => {
    const watch = new PageWatch()
    expect(
      watch.onEvent("Page.javascriptDialogOpening", {
        type: "alert",
        message: "Guardado"
      })
    ).toBe("accept")
    expect(watch.dialog).toBeNull()
    expect(watch.takeNotices()).toEqual([
      "La página mostró un aviso: «Guardado»"
    ])
    expect(watch.takeNotices()).toEqual([])

    expect(
      watch.onEvent("Page.javascriptDialogOpening", {
        type: "confirm",
        message: "¿Borrar?"
      })
    ).toBeNull()
    expect(watch.dialog).toEqual({ type: "confirm", message: "¿Borrar?" })
    watch.onEvent("Page.javascriptDialogClosed", { result: true })
    expect(watch.dialog).toBeNull()
  })
})

describe("chromiumProfiles", () => {
  it("Windows usa LOCALAPPDATA", () => {
    const [chrome] = chromiumProfiles(
      "win32",
      { LOCALAPPDATA: "C:\\Users\\a\\AppData\\Local" },
      "C:\\Users\\a"
    )
    expect(chrome).toEqual({
      name: "Chrome",
      dir: "C:\\Users\\a\\AppData\\Local\\Google\\Chrome\\User Data"
    })
  })

  it("macOS y Linux", () => {
    expect(chromiumProfiles("darwin", {}, "/Users/a")[0]?.dir).toBe(
      "/Users/a/Library/Application Support/Google/Chrome"
    )
    expect(chromiumProfiles("linux", {}, "/home/a")[0]?.dir).toBe(
      "/home/a/.config/google-chrome"
    )
  })
})

describe("devToolsEndpoint", () => {
  it("arma el WebSocket del navegador", () => {
    expect(devToolsEndpoint("9222\r\n/devtools/browser/abc-123\n")).toBe(
      "ws://127.0.0.1:9222/devtools/browser/abc-123"
    )
  })

  it("descarta lo que no es un puerto válido", () => {
    expect(devToolsEndpoint("")).toBeNull()
    expect(devToolsEndpoint("hola\n/devtools/browser/x")).toBeNull()
    expect(devToolsEndpoint("9222\n/otra/cosa")).toBeNull()
  })
})

describe("toPagePoint", () => {
  it("pasa de la captura achicada a píxeles de la página", () => {
    expect(
      toPagePoint(
        { x: 800, y: 450 },
        { width: 1600, height: 900 },
        { width: 1920, height: 1080 }
      )
    ).toEqual({ x: 960, y: 540 })
  })

  it("rechaza un punto fuera de la captura", () => {
    expect(() =>
      toPagePoint(
        { x: 2000, y: 10 },
        { width: 1600, height: 900 },
        { width: 1600, height: 900 }
      )
    ).toThrow(/fuera de la captura/)
  })
})
