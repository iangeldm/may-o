import type { WebContents } from "electron"
import type { IPty } from "node-pty"
import { existsSync, statSync } from "node:fs"
import path from "node:path"
import {
  OutputBuffer,
  clampSize,
  terminalEnv,
  terminalShell
} from "../src/features/desktop/libs/terminal-shell"
import type { TerminalInfo } from "../src/features/desktop/types"

/*
 * La terminal integrada de Work: consolas reales (node-pty: ConPTY en
 * Windows, pty en macOS y Linux) que viven en el proceso principal, en la
 * carpeta del proyecto. La ventana escribe y recibe por IPC con nombre fijo;
 * cada terminal guarda su salida reciente para que, al cambiar de
 * conversación y volver, se vea lo de antes. Es la terminal de la persona:
 * el agente no la ve.
 */

const MAX_TERMINALS = 8
const MAX_INPUT = 64_000

interface Session {
  info: TerminalInfo
  pty: IPty
  output: OutputBuffer
}

type NodePty = typeof import("node-pty")

export class Terminals {
  private sessions = new Map<string, Session>()
  private counter = 0
  private pty: NodePty | null | undefined

  constructor(private target: () => WebContents | null) {}

  /** node-pty se carga al usarlo: si falta (una build rota), solo la terminal falla. */
  private load(): NodePty | null {
    if (this.pty === undefined) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports -- módulo nativo, fuera del bundle
        this.pty = require("node-pty") as NodePty
      } catch {
        this.pty = null
      }
    }
    return this.pty
  }

  create(input: unknown): TerminalInfo | { error: string } {
    const { cwd, cols, rows } = (input ?? {}) as Record<string, unknown>
    if (typeof cwd !== "string" || !path.isAbsolute(cwd) || !isDir(cwd)) {
      return { error: "Esa carpeta no existe." }
    }
    if (this.sessions.size >= MAX_TERMINALS) {
      return { error: `Hay ${MAX_TERMINALS} terminales abiertas: cierra una.` }
    }
    const pty = this.load()
    if (!pty) {
      return { error: "La terminal no está disponible en esta versión." }
    }
    const shell = terminalShell(process.platform, process.env, existsSync)
    const size = clampSize(cols, rows)
    let child: IPty
    try {
      child = pty.spawn(shell.file, shell.args, {
        name: "xterm-256color",
        cwd,
        cols: size.cols,
        rows: size.rows,
        env: terminalEnv(process.env),
        useConpty: true
      })
    } catch (error) {
      return {
        error: `No se pudo abrir ${shell.name}: ${error instanceof Error ? error.message : String(error)}`
      }
    }
    this.counter += 1
    const id = `t${this.counter}`
    const session: Session = {
      info: { id, name: shell.name, cwd, exited: false },
      pty: child,
      output: new OutputBuffer()
    }
    this.sessions.set(id, session)
    child.onData((data) => {
      session.output.push(data)
      this.send("terminal:data", { id, data })
    })
    child.onExit(({ exitCode }) => {
      session.info.exited = true
      const note = `\r\n[El proceso terminó (código ${exitCode}).]\r\n`
      session.output.push(note)
      this.send("terminal:exit", { id, exitCode })
    })
    return { ...session.info }
  }

  write(id: unknown, data: unknown) {
    const session = this.get(id)
    if (!session || session.info.exited || typeof data !== "string") return
    session.pty.write(data.slice(0, MAX_INPUT))
  }

  resize(id: unknown, cols: unknown, rows: unknown) {
    const session = this.get(id)
    if (!session || session.info.exited) return
    const size = clampSize(cols, rows)
    try {
      session.pty.resize(size.cols, size.rows)
    } catch {
      // Se cerró justo ahora.
    }
  }

  /** Las de una carpeta (las del proyecto abierto). */
  list(cwd: unknown): TerminalInfo[] {
    return [...this.sessions.values()]
      .filter((session) => session.info.cwd === cwd)
      .map((session) => ({ ...session.info }))
  }

  /** Lo que escribió hasta ahora (al volver a mostrarla). */
  output(id: unknown): string {
    return this.get(id)?.output.text() ?? ""
  }

  kill(id: unknown) {
    const session = this.get(id)
    if (!session) return
    this.sessions.delete(session.info.id)
    if (!session.info.exited) {
      try {
        session.pty.kill()
      } catch {
        // Ya no estaba.
      }
    }
  }

  /** Al salir de la app. */
  killAll() {
    for (const id of [...this.sessions.keys()]) this.kill(id)
  }

  private get(id: unknown) {
    return typeof id === "string" ? this.sessions.get(id) : undefined
  }

  private send(channel: string, payload: unknown) {
    const contents = this.target()
    if (contents && !contents.isDestroyed()) contents.send(channel, payload)
  }
}

function isDir(folder: string) {
  try {
    return statSync(folder).isDirectory()
  } catch {
    return false
  }
}
