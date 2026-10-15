// Idea de opencode (MIT, © 2025 opencode): packages/opencode/src/lsp/client.ts
import { type ChildProcess, spawn } from "node:child_process"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { currentPlatform } from "../platform"

/*
 * Un cliente LSP mínimo sobre stdio (JSON-RPC con `Content-Length`), sin
 * dependencias: arranca el servidor, abre o actualiza archivos y recibe sus
 * diagnósticos; pide definición, referencias, hover y símbolos. Responde
 * `null` a lo que el servidor pregunte (configuración, progreso…) para que
 * nunca se quede esperando.
 */

export interface Position {
  line: number
  character: number
}
export interface Range {
  start: Position
  end: Position
}
export interface Location {
  uri: string
  range: Range
}
export interface Diagnostic {
  range: Range
  /** 1 error, 2 aviso, 3 información, 4 pista. */
  severity?: number
  message: string
  source?: string
  code?: string | number
}

export interface LaunchCommand {
  program: string
  args: string[]
  env?: NodeJS.ProcessEnv
  /** Lo que el servidor recibe en `initialize` (p. ej. dónde está tsserver). */
  initializationOptions?: unknown
}

type Pending = {
  resolve: (value: unknown) => void
  reject: (error: Error) => void
  timer: NodeJS.Timeout
}

const REQUEST_MS = 20_000
const HEADER_END = "\r\n\r\n"

export class LspClient {
  private child: ChildProcess
  private buffer = Buffer.alloc(0)
  private nextId = 1
  private pending = new Map<number, Pending>()
  private versions = new Map<string, number>()
  private diagnostics = new Map<string, Diagnostic[]>()
  private waiters = new Map<string, (() => void)[]>()
  private closed = false
  lastUsed = Date.now()

  private constructor(
    command: LaunchCommand,
    cwd: string,
    private onExit: () => void
  ) {
    this.child = spawn(command.program, command.args, {
      cwd,
      windowsHide: true,
      stdio: ["pipe", "pipe", "ignore"],
      env: command.env
    })
    // No mantienen vivo el proceso (mayo -p termina); las esperas sí.
    this.child.unref()
    for (const stream of [this.child.stdin, this.child.stdout]) {
      ;(stream as { unref?: () => void } | null)?.unref?.()
    }
    this.child.stdout?.on("data", (chunk: Buffer) => this.read(chunk))
    this.child.on("exit", () => this.close())
    this.child.on("error", () => this.close())
    // Un servidor que se cae no tumba al agente.
    this.child.stdin?.on("error", () => this.close())
  }

  /** Arranca y negocia con el servidor (`initialize` + `initialized`). */
  static async start(
    command: LaunchCommand,
    root: string,
    onExit: () => void = () => {}
  ): Promise<LspClient> {
    const client = new LspClient(command, root, onExit)
    const uri = pathToFileURL(root).href
    try {
      await client.request(
        "initialize",
        {
          processId: process.pid,
          rootUri: uri,
          workspaceFolders: [{ uri, name: "proyecto" }],
          initializationOptions: command.initializationOptions,
          capabilities: {
            textDocument: {
              synchronization: { didSave: true, dynamicRegistration: false },
              publishDiagnostics: { relatedInformation: false },
              definition: { linkSupport: false },
              references: {},
              hover: { contentFormat: ["plaintext", "markdown"] },
              documentSymbol: { hierarchicalDocumentSymbolSupport: true }
            },
            workspace: {
              workspaceFolders: true,
              configuration: true,
              symbol: {}
            },
            window: { workDoneProgress: false }
          }
        },
        60_000
      )
    } catch (error) {
      client.kill()
      throw error
    }
    client.notify("initialized", {})
    return client
  }

  get alive() {
    return !this.closed
  }

  /** Abre el archivo o manda su texto nuevo; los diagnósticos llegan solos. */
  touch(file: string, text: string, languageId: string) {
    this.lastUsed = Date.now()
    const uri = pathToFileURL(file).href
    const version = (this.versions.get(uri) ?? 0) + 1
    this.versions.set(uri, version)
    this.diagnostics.delete(uriKey(uri))
    if (version === 1) {
      this.notify("textDocument/didOpen", {
        textDocument: { uri, languageId, version, text }
      })
    } else {
      this.notify("textDocument/didChange", {
        textDocument: { uri, version },
        contentChanges: [{ text }]
      })
    }
    this.notify("textDocument/didSave", { textDocument: { uri }, text })
    return uri
  }

  /**
   * Espera los diagnósticos de `uri`: el primer aviso y un momento más (hay
   * servidores que mandan primero la sintaxis y luego los tipos).
   */
  async diagnosticsFor(
    uri: string,
    timeoutMs: number,
    settleMs = 300
  ): Promise<Diagnostic[] | null> {
    const key = uriKey(uri)
    const deadline = Date.now() + timeoutMs
    const next = (ms: number) =>
      new Promise<boolean>((resolve) => {
        const timer = setTimeout(
          () => {
            remove()
            resolve(false)
          },
          Math.max(0, ms)
        )
        const done = () => {
          clearTimeout(timer)
          resolve(true)
        }
        const list = [...(this.waiters.get(key) ?? []), done]
        this.waiters.set(key, list)
        const remove = () =>
          this.waiters.set(
            key,
            (this.waiters.get(key) ?? []).filter((item) => item !== done)
          )
      })
    if (!this.diagnostics.has(key) && !(await next(deadline - Date.now()))) {
      return null
    }
    while (await next(Math.min(settleMs, deadline - Date.now()))) {
      // Llegó otra tanda: se espera un poco más por si hay otra.
    }
    return this.diagnostics.get(key) ?? []
  }

  request<T = unknown>(
    method: string,
    params: unknown,
    timeoutMs = REQUEST_MS
  ): Promise<T> {
    if (this.closed) {
      return Promise.reject(new Error("El servidor de lenguaje se cerró."))
    }
    this.lastUsed = Date.now()
    const id = this.nextId++
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`El servidor de lenguaje no respondió a ${method}.`))
      }, timeoutMs)
      this.pending.set(id, {
        resolve: resolve as (value: unknown) => void,
        reject,
        timer
      })
      this.write({ jsonrpc: "2.0", id, method, params })
    })
  }

  notify(method: string, params: unknown) {
    this.write({ jsonrpc: "2.0", method, params })
  }

  /** `shutdown` + `exit`, y si no se va, se mata. */
  /** `shutdown` + `exit`; si en 2 s no se fue, se mata. Espera a que salga. */
  async stop() {
    const child = this.child
    const exited = new Promise<void>((resolve) => {
      if (child.exitCode !== null || child.signalCode !== null) resolve()
      else child.once("exit", () => resolve())
    })
    if (!this.closed) {
      await this.request("shutdown", null, 3000).catch(() => {})
      this.notify("exit", null)
    }
    const timer = setTimeout(() => this.kill(), 2000)
    await exited
    clearTimeout(timer)
  }

  /** Mata el servidor y lo que arrancó (tsserver, por ejemplo). */
  kill() {
    this.close()
    if (this.child.exitCode === null) currentPlatform().killTree(this.child)
  }

  private write(message: unknown) {
    if (this.closed || !this.child.stdin?.writable) return
    const body = Buffer.from(JSON.stringify(message), "utf8")
    this.child.stdin.write(
      Buffer.concat([
        Buffer.from(`Content-Length: ${body.length}${HEADER_END}`, "ascii"),
        body
      ])
    )
  }

  private read(chunk: Buffer) {
    this.buffer = Buffer.concat([this.buffer, chunk])
    for (;;) {
      const end = this.buffer.indexOf(HEADER_END)
      if (end < 0) return
      const header = this.buffer.subarray(0, end).toString("ascii")
      const length = Number(/Content-Length:\s*(\d+)/i.exec(header)?.[1])
      if (!Number.isFinite(length)) {
        // Cabecera rota: se descarta y se sigue.
        this.buffer = this.buffer.subarray(end + HEADER_END.length)
        continue
      }
      const start = end + HEADER_END.length
      if (this.buffer.length < start + length) return
      const body = this.buffer.subarray(start, start + length).toString("utf8")
      this.buffer = this.buffer.subarray(start + length)
      try {
        this.handle(JSON.parse(body) as Record<string, unknown>)
      } catch {
        // Un mensaje que no es JSON: se ignora.
      }
    }
  }

  private handle(message: Record<string, unknown>) {
    const id = message.id
    if (typeof message.method === "string") {
      // Una pregunta del servidor: siempre se contesta.
      if (id !== undefined) {
        const result =
          message.method === "workspace/configuration"
            ? ((message.params as { items?: unknown[] })?.items ?? []).map(
                () => null
              )
            : null
        this.write({ jsonrpc: "2.0", id, result })
        return
      }
      if (message.method === "textDocument/publishDiagnostics") {
        const params = message.params as {
          uri: string
          diagnostics: Diagnostic[]
        }
        const uri = uriKey(params.uri)
        this.diagnostics.set(uri, params.diagnostics ?? [])
        const waiting = this.waiters.get(uri) ?? []
        this.waiters.delete(uri)
        for (const wake of waiting) wake()
      }
      return
    }
    if (typeof id !== "number") return
    const pending = this.pending.get(id)
    if (!pending) return
    this.pending.delete(id)
    clearTimeout(pending.timer)
    if (message.error) {
      const error = message.error as { message?: string }
      pending.reject(
        new Error(error.message ?? "Error del servidor de lenguaje.")
      )
    } else {
      pending.resolve(message.result)
    }
  }

  private close() {
    if (this.closed) return
    this.closed = true
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer)
      pending.reject(new Error("El servidor de lenguaje se cerró."))
    }
    this.pending.clear()
    this.onExit()
  }
}

/**
 * Los servidores escriben la URI a su modo (`file:///c%3A/…` en Windows): se
 * compara por la ruta, sin mayúsculas donde el sistema no las distingue.
 */
export function uriKey(uri: string) {
  try {
    const file = path.normalize(fileURLToPath(uri))
    return currentPlatform().paths.caseInsensitive ? file.toLowerCase() : file
  } catch {
    return uri
  }
}
