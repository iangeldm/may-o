import { describe, expect, it, vi } from "vitest"
import { UpstashStore } from "./upstash-store"

const CONFIG = { url: "https://redis.example.com/", token: "t0ken" }

function fakeFetch(results: unknown[] | Error) {
  return vi.fn(async (_url: string, _init?: RequestInit) => {
    if (results instanceof Error) throw results
    return new Response(JSON.stringify(results), { status: 200 })
  })
}

function storeWith(fetcher: ReturnType<typeof fakeFetch>) {
  const store = new UpstashStore(CONFIG, "ai", fetcher as never)
  store.init({ windowMs: 60_000 } as never)
  return store
}

describe("UpstashStore", () => {
  it("cuenta con INCR + PEXPIRE NX en un solo viaje", async () => {
    const fetcher = fakeFetch([
      { result: 3 },
      { result: 0 },
      { result: 42_000 }
    ])
    const info = await storeWith(fetcher).increment("persona-1")
    expect(info.totalHits).toBe(3)
    expect(info.resetTime!.getTime() - Date.now()).toBeGreaterThan(41_000)
    const [url, init] = fetcher.mock.calls[0]
    expect(url).toBe("https://redis.example.com/pipeline")
    expect((init!.headers as Record<string, string>).Authorization).toBe(
      "Bearer t0ken"
    )
    expect(JSON.parse(String(init!.body))).toEqual([
      ["INCR", "mayo:rl:ai:persona-1"],
      ["PEXPIRE", "mayo:rl:ai:persona-1", "60000", "NX"],
      ["PTTL", "mayo:rl:ai:persona-1"]
    ])
  })

  it("si Upstash falla, sigue contando en memoria", async () => {
    const store = storeWith(fakeFetch(new Error("sin red")))
    expect((await store.increment("ip-1")).totalHits).toBe(1)
    expect((await store.increment("ip-1")).totalHits).toBe(2)
  })

  it("un error de Redis dentro del pipeline también cae a memoria", async () => {
    const store = storeWith(fakeFetch([{ error: "WRONGTYPE" }]))
    expect((await store.increment("x")).totalHits).toBe(1)
  })
})
