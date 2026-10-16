import type { WebContents } from "electron"
import type { PageWatch } from "../../src/features/desktop/libs/browser-page"

/*
 * Chrome DevTools Protocol. El navegador de Mayo lo habla con
 * `webContents.debugger` de Electron y el Chrome de la persona por WebSocket
 * (sesiones planas, `flatten: true`). Lo de arriba solo ve `CdpSession`.
 */

const COMMAND_TIMEOUT_MS = 20_000
// Lo que se espera a que la página acepte un clic o una tecla (ver `unblocked`).
const INPUT_WAIT_MS = 1500

type Listener = (method: string, params: unknown) => void

/** Una página (o el navegador entero) a la que se le mandan comandos CDP. */
export interface CdpSession {
  send: <T = Record<string, unknown>>(
    method: string,
    params?: Record<string, unknown>
  ) => Promise<T>
  /** Escucha los eventos; devuelve cómo dejar de escuchar. */
  on: (listener: Listener) => () => void
}

/** La conexión con un Chrome que tiene la depuración remota activa. */
export class CdpConnection {
  private socket: WebSocket
  private nextId = 1
  private pending = new Map<
    number,
    { resolve: (value: unknown) => void; reject: (error: Error) => void }
  >()
  private listeners = new Set<
    (method: string, params: unknown, sessionId?: string) => void
  >()
  closed = false

  private constructor(socket: WebSocket) {
    this.socket = socket
    socket.addEventListener("message", (event) => this.receive(event.data))
    socket.addEventListener("close", () => this.shutdown())
    socket.addEventListener("error", () => this.shutdown())
  }

  /**
   * Abre el WebSocket. Con chrome://inspect/#remote-debugging, Chrome le
   * pregunta a la persona si deja conectar: por eso el plazo es largo.
   */
  static open(url: string, timeoutMs: number): Promise<CdpConnection> {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(url)
      const timer = setTimeout(() => {
        socket.close()
        reject(new Error("Chrome no respondió a tiempo."))
      }, timeoutMs)
      socket.addEventListener("open", () => {
        clearTimeout(timer)
        resolve(new CdpConnection(socket))
      })
      socket.addEventListener("error", () => {
        clearTimeout(timer)
        reject(new Error("No pude conectarme a Chrome."))
      })
    })
  }

  send<T = Record<string, unknown>>(
    method: string,
    params: Record<string, unknown> = {},
    sessionId?: string
  ): Promise<T> {
    if (this.closed) return Promise.reject(new Error("Chrome se desconectó."))
    const id = this.nextId++
    this.socket.send(JSON.stringify({ id, method, params, sessionId }))
    return withTimeout(
      new Promise<T>((resolve, reject) =>
        this.pending.set(id, {
          resolve: resolve as (value: unknown) => void,
          reject
        })
      ),
      COMMAND_TIMEOUT_MS,
      `Chrome no respondió (${method}).`
    ).finally(() => this.pending.delete(id))
  }

  onEvent(
    listener: (method: string, params: unknown, sessionId?: string) => void
  ) {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }

  /** Los comandos y eventos de una pestaña conectada con `attachToTarget`. */
  session(sessionId: string): CdpSession {
    return {
      send: (method, params) => this.send(method, params, sessionId),
      on: (listener) =>
        this.onEvent((method, params, from) => {
          if (from === sessionId) listener(method, params)
        })
    }
  }

  close() {
    this.socket.close()
    this.shutdown()
  }

  private receive(data: unknown) {
    let message: {
      id?: number
      method?: string
      params?: unknown
      sessionId?: string
      result?: unknown
      error?: { message?: string }
    }
    try {
      message = JSON.parse(String(data))
    } catch {
      return
    }
    if (message.id !== undefined) {
      const waiting = this.pending.get(message.id)
      if (!waiting) return
      if (message.error) {
        waiting.reject(new Error(message.error.message ?? "Error de Chrome."))
      } else waiting.resolve(message.result ?? {})
      return
    }
    if (message.method) {
      for (const listener of this.listeners)
        listener(message.method, message.params, message.sessionId)
    }
  }

  private shutdown() {
    if (this.closed) return
    this.closed = true
    for (const waiting of this.pending.values())
      waiting.reject(new Error("Chrome se desconectó."))
    this.pending.clear()
  }
}

/** CDP de una ventana de Electron (el navegador de Mayo). */
export function electronSession(contents: WebContents): CdpSession {
  const debug = contents.debugger
  if (!debug.isAttached()) debug.attach("1.3")
  return {
    send: (method, params) =>
      withTimeout(
        debug.sendCommand(method, params),
        COMMAND_TIMEOUT_MS,
        `La página no respondió (${method}).`
      ),
    on: (listener) => {
      const handler = (_event: unknown, method: string, params: unknown) =>
        listener(method, params)
      debug.on("message", handler)
      return () => void debug.off("message", handler)
    }
  }
}

/**
 * Conecta la consola y los diálogos de una página con su `PageWatch`. Los
 * avisos (`alert`) se aceptan solos: si no, la página queda congelada.
 */
export async function watchPage(session: CdpSession, watch: PageWatch) {
  session.on((method, params) => {
    if (watch.onEvent(method, params) === "accept") {
      void session
        .send("Page.handleJavaScriptDialog", { accept: true })
        .catch(() => {})
    }
  })
  await Promise.all(
    ["Page.enable", "Runtime.enable", "Log.enable"].map((method) =>
      session.send(method).catch(() => {})
    )
  )
}

/** Un clic real del mouse (píxeles CSS de la página). */
export async function cdpClick(session: CdpSession, x: number, y: number) {
  const point = { x: Math.round(x), y: Math.round(y) }
  await session.send("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    ...point
  })
  for (const type of ["mousePressed", "mouseReleased"]) {
    await unblocked(
      session.send("Input.dispatchMouseEvent", {
        type,
        ...point,
        button: "left",
        clickCount: 1
      })
    )
  }
}

/** Pulsa Enter en lo que tenga el foco. */
export async function cdpEnter(session: CdpSession) {
  const key = { key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 }
  await unblocked(
    session.send("Input.dispatchKeyEvent", {
      type: "keyDown",
      ...key,
      text: "\r"
    })
  )
  await unblocked(
    session.send("Input.dispatchKeyEvent", { type: "keyUp", ...key })
  )
}

/*
 * Si el clic o la tecla abre un confirm, Chrome no contesta el comando hasta
 * que alguien cierre el diálogo: se sigue sin esperar y la lectura de la
 * página lo muestra.
 */
function unblocked(command: Promise<unknown>) {
  return Promise.race([
    command.catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, INPUT_WAIT_MS))
  ])
}

export function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  message: string
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), ms)
    })
  ]).finally(() => clearTimeout(timer))
}
