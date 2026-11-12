import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { Agent, fetch as undiciFetch } from "undici"
import { describe, expect, it } from "vitest"
import { createGuardedLookup, readTextLimited } from "@/libs/net/network-guard"

/** Un DNS falso que siempre contesta esas IPs. */
function fakeDns(...addresses: string[]) {
  return (
    _host: string,
    callback: (
      error: Error | null,
      list: { address: string; family: number }[]
    ) => void
  ) =>
    callback(
      null,
      addresses.map((address) => ({
        address,
        family: address.includes(":") ? 6 : 4
      }))
    )
}

function run(lookup: ReturnType<typeof createGuardedLookup>, all: boolean) {
  return new Promise<{ error: Error | null; result: unknown }>((resolve) =>
    lookup("ejemplo.test", { all }, (error, result) =>
      resolve({ error, result })
    )
  )
}

describe("createGuardedLookup", () => {
  it("deja conectar a IPs públicas", async () => {
    const lookup = createGuardedLookup(false, fakeDns("93.184.216.34"))
    expect(await run(lookup, false)).toEqual({
      error: null,
      result: "93.184.216.34"
    })
  })

  it("frena el nombre que al conectar apunta a una IP interna (rebinding)", async () => {
    for (const ip of ["127.0.0.1", "169.254.169.254", "::ffff:10.0.0.1"]) {
      const lookup = createGuardedLookup(false, fakeDns("8.8.8.8", ip))
      const { error } = await run(lookup, true)
      expect(error?.message, ip).toMatch(/públicos/)
    }
  })

  it("con modelos locales deja la red local", async () => {
    const lookup = createGuardedLookup(true, fakeDns("127.0.0.1"))
    expect((await run(lookup, false)).error).toBeNull()
  })

  it("el agente no conecta aunque el servidor exista", async () => {
    const server = createServer((_req, res) => res.end("secreto"))
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
    const { port } = server.address() as AddressInfo
    const agent = new Agent({
      connect: { lookup: createGuardedLookup(false, fakeDns("127.0.0.1")) }
    })
    try {
      await expect(
        undiciFetch(`http://interno.test:${port}/`, { dispatcher: agent })
      ).rejects.toMatchObject({
        cause: { message: expect.stringMatching(/públicos/) }
      })
    } finally {
      await agent.close()
      server.close()
    }
  })
})

describe("readTextLimited", () => {
  it("corta en el tope de bytes", async () => {
    const big = "a".repeat(10_000)
    expect(await readTextLimited(new Response(big), 100)).toBe("a".repeat(100))
    expect(await readTextLimited(new Response("hola"), 100)).toBe("hola")
  })
})
