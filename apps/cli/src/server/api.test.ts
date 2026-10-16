import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from "node:fs"
import { type IncomingMessage, type Server, createServer } from "node:http"
import type { AddressInfo } from "node:net"
import os from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { closeStores } from "@may-o/agent"
import { type ScriptStep, scriptedModel } from "@may-o/agent/testing"
import { closeLinks, setMeta } from "../gateway/links"
import type { ResolvedModel } from "../models"
import { clientIp, createApi } from "./api"
import { userSpace } from "./space"
import { addUser, userFiles } from "./users"
import { forgetMasterKey, userKey } from "./vault"

/*
 * `mayo serve` de punta a punta: un servidor HTTP de verdad, dos personas y
 * el modelo guionado (cada prueba pone su guion).
 */

const root = mkdtempSync(path.join(os.tmpdir(), "mayo-serve-"))
let server: Server
let base = ""
let model = scriptedModel([{ text: "hola" }])
/** El guion de la prueba (un solo modelo: sigue entre turnos). */
const useScript = (steps: ScriptStep[]) => {
  model = scriptedModel(steps)
}
let admin = { token: "", id: "" }
let ana = { token: "", id: "" }
let beto = { token: "", id: "" }

beforeAll(async () => {
  process.env.MAYO_HOME = path.join(root, "home")
  forgetMasterKey()
  const first = addUser("duena", "admin")
  admin = { token: first.token, id: first.user.id }
  const a = addUser("ana")
  ana = { token: a.token, id: a.user.id }
  const b = addUser("beto")
  beto = { token: b.token, id: b.user.id }
  server = createServer(
    createApi("test", {
      resolver: () => async (id) =>
        ({
          model,
          id,
          source: "anthropic",
          modelId: "claude-test",
          direct: true
        }) satisfies ResolvedModel
    })
  )
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(() => {
  server.close()
  closeLinks()
  closeStores()
  rmSync(root, { recursive: true, force: true })
})

async function call(
  token: string,
  method: string,
  pathname: string,
  body?: unknown
) {
  const response = await fetch(`${base}${pathname}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { "Content-Type": "application/json" } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  })
  const text = await response.text()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- cada prueba sabe qué espera
  let json: any = null
  try {
    json = JSON.parse(text)
  } catch {
    // SSE
  }
  return { status: response.status, text, json }
}

async function newThread(token: string, body: unknown = {}) {
  await call(token, "PUT", "/v1/settings", { model: "anthropic:claude-test" })
  const created = await call(token, "POST", "/v1/threads", body)
  expect(created.status).toBe(201)
  return (created.json as { id: string }).id
}

describe("mayo serve", () => {
  it("salud sin token; lo demás pide token", async () => {
    expect((await fetch(`${base}/v1/health`)).status).toBe(200)
    expect((await call("", "GET", "/v1/me")).status).toBe(401)
    expect((await call("mayo_falso", "GET", "/v1/me")).status).toBe(401)
    const me = await call(ana.token, "GET", "/v1/me")
    expect(me.json).toMatchObject({ name: "ana", role: "user", shell: false })
  })

  it("las claves quedan cifradas y nunca se devuelven", async () => {
    const key = "sk-ant-secreta-1234567890"
    expect(
      (await call(ana.token, "PUT", "/v1/keys/anthropic", { apiKey: key }))
        .status
    ).toBe(200)
    const listed = await call(ana.token, "GET", "/v1/keys")
    expect(listed.text).not.toContain(key)
    expect(listed.json).toEqual([
      expect.objectContaining({ provider: "anthropic", hint: "…7890" })
    ])
    const file = path.join(
      process.env.MAYO_HOME!,
      "server",
      "users",
      ana.id,
      "keys.json"
    )
    expect(readFileSync(file, "utf8")).not.toContain(key)
    expect(userKey(ana.id, "anthropic")).toBe(key)
    // La de ana no es de beto.
    expect(userKey(beto.id, "anthropic")).toBeNull()
  })

  it("responde por SSE y guarda la conversación", async () => {
    useScript([{ text: "¡Hola desde el servidor!" }])
    const id = await newThread(ana.token)
    const answer = await call(ana.token, "POST", `/v1/threads/${id}/messages`, {
      text: "hola"
    })
    expect(answer.status).toBe(200)
    expect(answer.text).toContain("data: ")
    expect(answer.text).toContain("¡Hola desde el servidor!")
    const thread = await call(ana.token, "GET", `/v1/threads/${id}`)
    const messages = (thread.json as { messages: { role: string }[] }).messages
    expect(messages.map((item) => item.role)).toEqual(["user", "assistant"])
  })

  it("cada persona ve solo lo suyo", async () => {
    useScript([{ text: "secreto de ana" }])
    const id = await newThread(ana.token)
    await call(ana.token, "POST", `/v1/threads/${id}/messages`, { text: "x" })
    expect((await call(beto.token, "GET", `/v1/threads/${id}`)).status).toBe(
      404
    )
    const list = await call(beto.token, "GET", "/v1/threads")
    expect(JSON.stringify(list.json)).not.toContain(id)
    const escape = await call(beto.token, "POST", "/v1/threads", {
      folder: "../../"
    })
    expect(escape.status).toBe(400)
  })

  it("una invitada no sale de su carpeta ni corre comandos", async () => {
    // Un archivo de ana que beto intenta leer.
    writeFileSync(path.join(userFiles(ana.id), "diario.txt"), "privado")
    const target = path.join(userFiles(ana.id), "diario.txt")
    useScript([
      {
        tools: [
          { name: "fs_read", input: { path: target } },
          { name: "sh_run", input: { command: "echo hola" } }
        ]
      },
      { text: "No pude." }
    ])
    const id = await newThread(beto.token)
    const answer = await call(
      beto.token,
      "POST",
      `/v1/threads/${id}/messages`,
      {
        text: "lee el diario de ana"
      }
    )
    expect(answer.text).toContain("fuera de tu carpeta")
    expect(answer.text).not.toContain("privado")
    // sh_run no existe para ella: el motor lo manda a la herramienta `invalid`.
    expect(answer.text).not.toContain('"exitCode"')
  })

  it("la dueña aprueba un comando por la API y el turno sigue", async () => {
    const folder = path.join(root, "proyecto")
    mkdirSync(folder, { recursive: true })
    useScript([
      {
        tools: [
          {
            name: "sh_run",
            input: {
              command: `node -e "require('fs').writeFileSync('ok.txt','1')"`
            }
          }
        ]
      },
      { text: "Listo." }
    ])
    const id = await newThread(admin.token, { folder })
    const first = await call(
      admin.token,
      "POST",
      `/v1/threads/${id}/messages`,
      {
        text: "crea ok.txt"
      }
    )
    expect(first.text).toContain("tool-approval-request")
    const thread = await call(admin.token, "GET", `/v1/threads/${id}`)
    const { pending } = thread.json as {
      pending: { approvals: { approvalId: string }[] }
    }
    expect(pending.approvals).toHaveLength(1)
    expect(existsSync(path.join(folder, "ok.txt"))).toBe(false)

    const second = await call(
      admin.token,
      "POST",
      `/v1/threads/${id}/messages`,
      {
        approvals: [
          { approvalId: pending.approvals[0].approvalId, approved: true }
        ]
      }
    )
    expect(second.text).toContain("Listo.")
    // El comando corrió (su salida trae exitCode): la prueba de la invitada lo usa.
    expect(second.text).toContain('"exitCode"')
    expect(existsSync(path.join(folder, "ok.txt"))).toBe(true)
  })

  it("valida lo que llega", async () => {
    const id = await newThread(ana.token)
    expect(
      (await call(ana.token, "POST", `/v1/threads/${id}/messages`, {})).status
    ).toBe(400)
    expect(
      (
        await call(ana.token, "POST", `/v1/threads/${id}/messages`, {
          approvals: [{ approvalId: "no-existe", approved: true }]
        })
      ).status
    ).toBe(400)
    expect(
      (await call(ana.token, "PUT", "/v1/keys/ollama", { apiKey: "xxxxxxxxx" }))
        .status
    ).toBe(400)
  })
})

describe("telegram", () => {
  it("cada persona pide su código y ve sus Telegram", async () => {
    setMeta("telegramBot", "mayo_test_bot")
    const pair = await call(ana.token, "POST", "/v1/telegram/pair")
    expect(pair.status).toBe(201)
    expect(pair.json.code).toMatch(/^[A-Z2-9]{8}$/)
    expect(pair.json.link).toBe(
      `https://t.me/mayo_test_bot?start=${pair.json.code}`
    )
    const status = await call(ana.token, "GET", "/v1/telegram")
    expect(status.json).toEqual({ bot: "@mayo_test_bot", linked: [] })
  })
})

describe("modelos de cada persona", () => {
  it("una invitada no usa las claves ni los locales de la dueña", async () => {
    process.env.OPENAI_API_KEY = "sk-de-la-duena-0000"
    try {
      const guest = userSpace({
        id: beto.id,
        name: "beto",
        role: "user",
        tokenHash: "",
        createdAt: ""
      })
      const owner = userSpace({
        id: admin.id,
        name: "duena",
        role: "admin",
        tokenHash: "",
        createdAt: ""
      })
      expect(await guest.resolve("openai:gpt-5")).toHaveProperty("error")
      expect(await guest.resolve("ollama:qwen3")).toHaveProperty("error")
      expect(await owner.resolve("openai:gpt-5")).not.toHaveProperty("error")
      expect(await owner.resolve("ollama:qwen3")).not.toHaveProperty("error")
    } finally {
      delete process.env.OPENAI_API_KEY
    }
  })
})

describe("detrás de un proxy", () => {
  const request = (forwarded?: string) =>
    ({
      socket: { remoteAddress: "172.18.0.5" },
      headers: forwarded ? { "x-forwarded-for": forwarded } : {}
    }) as unknown as IncomingMessage

  it("sin confiar, vale la IP de la conexión", () => {
    expect(clientIp(request("1.2.3.4"), false)).toBe("172.18.0.5")
  })

  it("confiando, vale la última de X-Forwarded-For (la de tu proxy)", () => {
    expect(clientIp(request("6.6.6.6, 1.2.3.4"), true)).toBe("1.2.3.4")
    expect(clientIp(request(), true)).toBe("172.18.0.5")
  })
})

describe("administrar el servidor (/v1/admin)", () => {
  it("solo la dueña entra; una invitada recibe 403", async () => {
    expect((await call(ana.token, "GET", "/v1/admin/status")).status).toBe(403)
    const status = await call(admin.token, "GET", "/v1/admin/status")
    expect(status.status).toBe(200)
    expect(status.json.version).toBe("test")
    expect(
      status.json.people.map((person: { name: string }) => person.name)
    ).toEqual(expect.arrayContaining(["duena", "ana", "beto"]))
    expect(status.json.channels.length).toBeGreaterThan(0)
    // Nunca se ve un token ni su hash.
    expect(status.text).not.toContain("tokenHash")
  })

  it("crea, rota el token y quita a una persona", async () => {
    const created = await call(admin.token, "POST", "/v1/admin/users", {
      name: "caro"
    })
    expect(created.status).toBe(201)
    expect(created.json.token).toMatch(/^mayo_/)
    const me = await call(created.json.token, "GET", "/v1/me")
    expect(me.json.name).toBe("caro")

    const rotated = await call(
      admin.token,
      "POST",
      "/v1/admin/users/caro/token"
    )
    expect((await call(created.json.token, "GET", "/v1/me")).status).toBe(401)
    expect((await call(rotated.json.token, "GET", "/v1/me")).status).toBe(200)

    const twice = await call(admin.token, "POST", "/v1/admin/users", {
      name: "caro"
    })
    expect(twice.status).toBe(400)
    expect(
      (await call(admin.token, "DELETE", "/v1/admin/users/caro")).status
    ).toBe(200)
    expect((await call(rotated.json.token, "GET", "/v1/me")).status).toBe(401)
  })

  it("los registros y la revisión llegan sin secretos", async () => {
    const logs = await call(admin.token, "GET", "/v1/admin/logs?part=serve")
    expect(logs.status).toBe(200)
    expect(
      logs.json.lines.some((line: { text: string }) =>
        line.text.includes("persona nueva: caro")
      )
    ).toBe(true)
    const doctor = await call(admin.token, "GET", "/v1/admin/doctor")
    expect(doctor.json.checks.length).toBeGreaterThan(3)
  })

  it("/v1/catalog: los de sus claves (sin claves, vacío)", async () => {
    const models = await call(beto.token, "GET", "/v1/catalog")
    expect(models.status).toBe(200)
    expect(models.json.models).toEqual([])
  })
})

describe("CORS (--cors / MAYO_CORS)", () => {
  const web = "https://may-o.vercel.app"

  it("sin permiso no responde con cabeceras CORS", async () => {
    delete process.env.MAYO_CORS
    const response = await fetch(`${base}/v1/health`, {
      headers: { Origin: web }
    })
    expect(response.headers.get("access-control-allow-origin")).toBeNull()
  })

  it("un origen permitido recibe las cabeceras y el permiso de red privada", async () => {
    process.env.MAYO_CORS = `${web}/, http://localhost:3000`
    try {
      const response = await fetch(`${base}/v1/threads`, {
        method: "OPTIONS",
        headers: {
          Origin: web,
          "Access-Control-Request-Method": "POST",
          "Access-Control-Request-Private-Network": "true"
        }
      })
      expect(response.status).toBe(204)
      expect(response.headers.get("access-control-allow-origin")).toBe(web)
      expect(response.headers.get("access-control-allow-private-network")).toBe(
        "true"
      )
      expect(response.headers.get("access-control-allow-headers")).toContain(
        "Authorization"
      )
      const other = await fetch(`${base}/v1/health`, {
        headers: { Origin: "https://otra.example" }
      })
      expect(other.headers.get("access-control-allow-origin")).toBeNull()
    } finally {
      delete process.env.MAYO_CORS
    }
  })
})
