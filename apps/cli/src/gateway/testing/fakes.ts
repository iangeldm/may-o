import { createHash } from "node:crypto"
import {
  type IncomingMessage,
  type Server,
  type ServerResponse,
  createServer
} from "node:http"
import type { AddressInfo } from "node:net"
import type { Duplex } from "node:stream"

/*
 * Plataformas de mentira para las pruebas del gateway (solo pruebas): un
 * servidor HTTP que anota lo que recibe y responde lo que diga la prueba, y
 * un servidor WebSocket mínimo (RFC 6455: texto, ping, cierre) para el
 * Gateway de Discord y el Socket Mode de Slack. Sin red de verdad.
 */

export interface Recorded {
  method: string
  path: string
  headers: IncomingMessage["headers"]
  body: string
  json: unknown
}

export type Route = (request: Recorded) => {
  status?: number
  json?: unknown
  body?: string | Buffer
} | null

export interface FakeServer {
  url: string
  wsUrl: string
  requests: Recorded[]
  sockets: FakeSocket[]
  close: () => Promise<void>
  /** Espera a que llegue un pedido que cumpla (o falla a los 5 s). */
  waitFor: (
    match: (request: Recorded) => boolean,
    ms?: number
  ) => Promise<Recorded>
  waitForSocket: () => Promise<FakeSocket>
}

export async function fakeServer(
  route: Route,
  onSocket?: (socket: FakeSocket) => void
): Promise<FakeServer> {
  const requests: Recorded[] = []
  const sockets: FakeSocket[] = []
  const server: Server = createServer(
    async (req: IncomingMessage, res: ServerResponse) => {
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(chunk as Buffer)
      const body = Buffer.concat(chunks).toString("utf8")
      let json: unknown = null
      try {
        json = body ? JSON.parse(body) : null
      } catch {
        // Formulario (Slack) o nada.
        if (body.includes("=")) {
          json = Object.fromEntries(new URLSearchParams(body))
        }
      }
      const url = new URL(req.url ?? "/", "http://localhost")
      const recorded: Recorded = {
        method: req.method ?? "GET",
        path: url.pathname + url.search,
        headers: req.headers,
        body,
        json
      }
      requests.push(recorded)
      const answer = route(recorded) ?? { status: 404, json: { error: "no" } }
      if (answer.body !== undefined) {
        res.writeHead(answer.status ?? 200)
        res.end(answer.body)
        return
      }
      res.writeHead(answer.status ?? 200, {
        "Content-Type": "application/json"
      })
      res.end(JSON.stringify(answer.json ?? {}))
    }
  )
  server.on("upgrade", (req: IncomingMessage, socket: Duplex) => {
    const key = String(req.headers["sec-websocket-key"] ?? "")
    const accept = createHash("sha1")
      .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
      .digest("base64")
    socket.write(
      [
        "HTTP/1.1 101 Switching Protocols",
        "Upgrade: websocket",
        "Connection: Upgrade",
        `Sec-WebSocket-Accept: ${accept}`,
        "",
        ""
      ].join("\r\n")
    )
    const fake = new FakeSocket(socket, req.url ?? "/")
    sockets.push(fake)
    onSocket?.(fake)
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const port = (server.address() as AddressInfo).port
  const waitFor = async (match: (request: Recorded) => boolean, ms = 5000) => {
    const until = Date.now() + ms
    for (;;) {
      const found = requests.find(match)
      if (found) return found
      if (Date.now() > until) {
        throw new Error(
          `No llegó el pedido. Llegaron: ${requests.map((item) => `${item.method} ${item.path} ${item.body.slice(0, 200)}`).join(" | ")}`
        )
      }
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
  }
  return {
    url: `http://127.0.0.1:${port}`,
    wsUrl: `ws://127.0.0.1:${port}`,
    requests,
    sockets,
    waitFor,
    waitForSocket: async () => {
      const until = Date.now() + 5000
      while (sockets.length === 0) {
        if (Date.now() > until) throw new Error("Nadie se conectó al socket.")
        await new Promise((resolve) => setTimeout(resolve, 20))
      }
      return sockets.at(-1)!
    },
    close: () =>
      new Promise<void>((resolve) => {
        for (const socket of sockets) socket.destroy()
        server.closeAllConnections()
        server.close(() => resolve())
      })
  }
}

/** Un WebSocket del lado del servidor: solo texto. */
export class FakeSocket {
  received: unknown[] = []
  private buffer = Buffer.alloc(0)
  private listeners: ((data: unknown) => void)[] = []

  constructor(
    private readonly socket: Duplex,
    readonly path: string
  ) {
    socket.on("data", (chunk: Buffer) => {
      this.buffer = Buffer.concat([this.buffer, chunk])
      this.parse()
    })
    socket.on("error", () => undefined)
  }

  send(data: unknown) {
    this.frame(0x1, Buffer.from(JSON.stringify(data)))
  }

  close(code = 1000) {
    const payload = Buffer.alloc(2)
    payload.writeUInt16BE(code)
    this.frame(0x8, payload)
    this.socket.end()
  }

  destroy() {
    this.socket.destroy()
  }

  /** Espera un mensaje del cliente que cumpla. */
  async next(match: (data: unknown) => boolean = () => true, ms = 5000) {
    const found = this.received.find(match)
    if (found) return found
    return new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(
        () =>
          reject(
            new Error(
              `El cliente no mandó lo esperado: ${JSON.stringify(this.received)}`
            )
          ),
        ms
      )
      const listener = (data: unknown) => {
        if (!match(data)) return
        clearTimeout(timer)
        this.listeners = this.listeners.filter((item) => item !== listener)
        resolve(data)
      }
      this.listeners.push(listener)
    })
  }

  private frame(opcode: number, payload: Buffer) {
    const length = payload.length
    const header =
      length < 126
        ? Buffer.from([0x80 | opcode, length])
        : length < 65536
          ? Buffer.from([0x80 | opcode, 126, length >> 8, length & 0xff])
          : (() => {
              const big = Buffer.alloc(10)
              big[0] = 0x80 | opcode
              big[1] = 127
              big.writeBigUInt64BE(BigInt(length), 2)
              return big
            })()
    if (!this.socket.destroyed)
      this.socket.write(Buffer.concat([header, payload]))
  }

  private parse() {
    for (;;) {
      if (this.buffer.length < 2) return
      const opcode = this.buffer[0] & 0x0f
      const masked = (this.buffer[1] & 0x80) !== 0
      let length = this.buffer[1] & 0x7f
      let offset = 2
      if (length === 126) {
        if (this.buffer.length < 4) return
        length = this.buffer.readUInt16BE(2)
        offset = 4
      } else if (length === 127) {
        if (this.buffer.length < 10) return
        length = Number(this.buffer.readBigUInt64BE(2))
        offset = 10
      }
      const maskAt = offset
      if (masked) offset += 4
      if (this.buffer.length < offset + length) return
      const payload = Buffer.from(this.buffer.subarray(offset, offset + length))
      if (masked) {
        const mask = this.buffer.subarray(maskAt, maskAt + 4)
        for (let index = 0; index < payload.length; index++) {
          payload[index] ^= mask[index % 4]
        }
      }
      this.buffer = this.buffer.subarray(offset + length)
      if (opcode === 0x1) {
        let data: unknown = payload.toString("utf8")
        try {
          data = JSON.parse(String(data))
        } catch {
          // Texto suelto.
        }
        this.received.push(data)
        for (const listener of [...this.listeners]) listener(data)
      } else if (opcode === 0x8) {
        this.frame(0x8, payload.subarray(0, 2))
        this.socket.end()
      } else if (opcode === 0x9) {
        this.frame(0xa, payload)
      }
    }
  }
}

/** Espera a que algo sea cierto (o falla a los `ms`). */
export async function until(
  check: () => boolean,
  ms = 5000,
  what = "la condición"
) {
  const end = Date.now() + ms
  while (!check()) {
    if (Date.now() > end) throw new Error(`No se cumplió ${what}.`)
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}
