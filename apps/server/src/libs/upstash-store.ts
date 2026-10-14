import {
  type ClientRateLimitInfo,
  MemoryStore,
  type Options,
  type Store
} from "express-rate-limit"
import { logger } from "@/libs/logger"

/*
 * Los límites de peticiones en Upstash Redis (por su API REST, sin cliente
 * extra): así se comparten entre todas las instancias de Vercel. Ventana fija:
 * INCR + PEXPIRE NX en un solo viaje. Si Upstash no responde, el límite sigue
 * en memoria (mejor un límite por instancia que tumbar el API).
 */

const TIMEOUT_MS = 1500

export interface UpstashConfig {
  url: string
  token: string
}

export class UpstashStore implements Store {
  /** Cada limitador cuenta aparte (`general`, `ai`). */
  prefix: string
  localKeys = false
  private windowMs = 60_000
  private readonly fallback = new MemoryStore()
  private readonly config: UpstashConfig
  private readonly fetcher: typeof fetch

  constructor(config: UpstashConfig, prefix: string, fetcher = fetch) {
    this.config = { ...config, url: config.url.replace(/\/+$/, "") }
    this.prefix = `mayo:rl:${prefix}:`
    this.fetcher = fetcher
  }

  init(options: Options) {
    this.windowMs = options.windowMs
    this.fallback.init(options)
  }

  async increment(key: string): Promise<ClientRateLimitInfo> {
    const name = this.prefix + key
    try {
      const [hits, , ttl] = await this.pipeline([
        ["INCR", name],
        ["PEXPIRE", name, String(this.windowMs), "NX"],
        ["PTTL", name]
      ])
      const left = Number(ttl) > 0 ? Number(ttl) : this.windowMs
      return {
        totalHits: Number(hits),
        resetTime: new Date(Date.now() + left)
      }
    } catch (error) {
      logger.warn({ err: error }, "Upstash no respondió: límite en memoria")
      return this.fallback.increment(key)
    }
  }

  async decrement(key: string) {
    await this.pipeline([["DECR", this.prefix + key]]).catch(() =>
      this.fallback.decrement(key)
    )
  }

  async resetKey(key: string) {
    await this.pipeline([["DEL", this.prefix + key]]).catch(() =>
      this.fallback.resetKey(key)
    )
  }

  /** Varios comandos en un viaje; lanza si alguno falla. */
  private async pipeline(commands: string[][]): Promise<unknown[]> {
    const response = await this.fetcher(`${this.config.url}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.config.token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(TIMEOUT_MS)
    })
    if (!response.ok) throw new Error(`Upstash respondió ${response.status}`)
    const results = (await response.json()) as {
      result?: unknown
      error?: string
    }[]
    const failed = results.find((item) => item.error)
    if (failed) throw new Error(failed.error)
    return results.map((item) => item.result)
  }
}
