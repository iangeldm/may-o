import { createHmac } from "node:crypto"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync
} from "node:fs"
import { type Server, createServer as createHttpServer } from "node:http"
import { type AddressInfo, createServer as createTcpServer } from "node:net"
import os from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { closeStores } from "@may-o/agent"
import { type ScriptStep, scriptedModel } from "@may-o/agent/testing"
import type { ResolvedModel } from "../models"
import { createApi } from "../server/api"
import { spaceFor } from "../server/space"
import { addUser, listUsers, userFiles } from "../server/users"
import { forgetMasterKey } from "../server/vault"
import { DiscordChannel } from "./discord"
import {
  EmailChannel,
  ImapSmtpMailbox,
  type MailIn,
  type MailOut,
  type Mailbox,
  senderAuthenticated,
  stripQuoted
} from "./email"
import { Gateway } from "./gateway"
import {
  channelLinkOf,
  closeLinks,
  createPairing,
  getMeta,
  pushOutbox
} from "./links"
import {
  channelSecret,
  missingFor,
  saveChannelConfig,
  saveChannelSecret
} from "./settings"
import { SlackChannel } from "./slack"
import {
  type FakeServer,
  type Recorded,
  fakeServer,
  until
} from "./testing/fakes"
import { WhatsAppChannel } from "./whatsapp"

/*
 * Cada canal de D9 contra su plataforma de mentira (servidores HTTP y
 * WebSocket locales) y el modelo guionado: emparejar con el código, un turno,
 * un permiso con botones (o con «sí» por correo). Sin red.
 */

const root = mkdtempSync(path.join(os.tmpdir(), "mayo-canales-"))
let model = scriptedModel([{ text: "hola" }])
const useScript = (steps: ScriptStep[]) => {
  model = scriptedModel(steps)
}
const resolver = () => async (id: string) =>
  ({
    model,
    id,
    source: "anthropic",
    modelId: "claude-test",
    direct: true
  }) satisfies ResolvedModel
let duena = ""
let ana = ""
const closers: (() => unknown)[] = []

beforeAll(() => {
  process.env.MAYO_HOME = path.join(root, "home")
  forgetMasterKey()
  duena = addUser("duena", "admin").user.id
  ana = addUser("ana").user.id
  for (const id of [duena, ana]) {
    spaceFor(listUsers().find((user) => user.id === id)!).saveSettings({
      model: "anthropic:claude-test"
    })
  }
})

afterAll(async () => {
  for (const close of closers.reverse()) await close()
  closeLinks()
  closeStores()
  rmSync(root, { recursive: true, force: true })
})

/** Un comando que deja un archivo (la dueña tiene terminal). */
const writeFile = (name: string): ScriptStep[] => [
  {
    tools: [
      {
        name: "sh_run",
        input: {
          command: `node -e "require('fs').writeFileSync('${name}','1')"`
        }
      }
    ]
  },
  { text: "Hecho." }
]

describe("WhatsApp (Cloud API)", () => {
  let graph: FakeServer
  let api: Server
  let base = ""
  let gateway: Gateway
  let sentCount = 0
  const appSecret = "secreto-de-la-app-123"
  const verifyToken = "verificame-por-favor"

  const sent = (to: string) => (request: Recorded) =>
    request.method === "POST" &&
    request.path === "/v23.0/PNID/messages" &&
    (request.json as { to?: string }).to === to

  const webhook = (body: unknown, secret = appSecret) => {
    const raw = JSON.stringify(body)
    return fetch(`${base}/v1/whatsapp/webhook`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Hub-Signature-256": `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`
      },
      body: raw
    })
  }
  const message = (from: string, extra: Record<string, unknown>) => ({
    object: "whatsapp_business_account",
    entry: [
      {
        changes: [
          {
            value: {
              metadata: { phone_number_id: "PNID" },
              contacts: [{ wa_id: from, profile: { name: `persona ${from}` } }],
              messages: [{ from, id: `wamid.${from}.${Date.now()}`, ...extra }]
            }
          }
        ]
      }
    ]
  })

  beforeAll(async () => {
    graph = await fakeServer((request) => {
      if (request.method === "GET" && request.path.startsWith("/v23.0/PNID")) {
        return { json: { display_phone_number: "+57 300 000 0000" } }
      }
      if (request.path === "/v23.0/PNID/messages") {
        return { json: { messages: [{ id: `wamid.out.${++sentCount}` }] } }
      }
      return null
    })
    closers.push(() => graph.close())
    saveChannelSecret("whatsapp", appSecret, "app-secret")
    saveChannelSecret("whatsapp", verifyToken, "verify-token")
    api = createHttpServer(createApi("test", { resolver }))
    await new Promise<void>((resolve) => api.listen(0, "127.0.0.1", resolve))
    base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`
    closers.push(() => new Promise((resolve) => api.close(resolve)))
    gateway = new Gateway({
      channels: [
        new WhatsAppChannel({
          token: "token-de-meta",
          phoneNumberId: "PNID",
          apiUrl: `${graph.url}/v23.0`,
          pollMs: 25
        })
      ],
      resolver,
      jobsEveryMs: 0,
      outboxEveryMs: 0
    })
    await gateway.start()
    closers.push(() => gateway.stop())
  })

  it("Meta verifica la URL con el token de verificación", async () => {
    const ok = await fetch(
      `${base}/v1/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=${verifyToken}&hub.challenge=4242`
    )
    expect(ok.status).toBe(200)
    expect(await ok.text()).toBe("4242")
    const bad = await fetch(
      `${base}/v1/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=otro&hub.challenge=1`
    )
    expect(bad.status).toBe(403)
  })

  it("sin la firma de Meta no entra nada", async () => {
    const { code } = createPairing(ana)
    const response = await webhook(
      message("571111", { type: "text", text: { body: code } }),
      "otro-secreto"
    )
    expect(response.status).toBe(401)
    await new Promise((resolve) => setTimeout(resolve, 150))
    expect(channelLinkOf("whatsapp", "571111")).toBeNull()
  })

  it("el código une el número; responde el agente", async () => {
    expect(getMeta("whatsappNumber")).toBe("573000000000")
    const { code } = createPairing(ana)
    expect(
      (await webhook(message("571111", { type: "text", text: { body: code } })))
        .status
    ).toBe(200)
    const welcome = await graph.waitFor(sent("571111"))
    expect((welcome.json as { text: { body: string } }).text.body).toMatch(
      /^Listo, ana/
    )
    expect(welcome.headers.authorization).toBe("Bearer token-de-meta")
    expect(channelLinkOf("whatsapp", "571111")?.userId).toBe(ana)

    useScript([{ text: "¡Hola desde WhatsApp!" }])
    await webhook(message("571111", { type: "text", text: { body: "hola" } }))
    await graph.waitFor(
      (request) =>
        sent("571111")(request) &&
        (request.json as { text?: { body: string } }).text?.body ===
          "¡Hola desde WhatsApp!"
    )
  })

  it("permisos con botones de respuesta", async () => {
    const { code } = createPairing(duena)
    await webhook(message("572222", { type: "text", text: { body: code } }))
    await graph.waitFor(sent("572222"))
    useScript(writeFile("wa.txt"))
    await webhook(
      message("572222", { type: "text", text: { body: "crea wa.txt" } })
    )
    const ask = await graph.waitFor(
      (request) =>
        sent("572222")(request) &&
        (request.json as { type: string }).type === "interactive"
    )
    const interactive = (
      ask.json as {
        interactive: {
          body: { text: string }
          action: { buttons: { reply: { id: string; title: string } }[] }
        }
      }
    ).interactive
    expect(interactive.body.text).toMatch(/^¿Permitir\?/)
    expect(
      interactive.action.buttons.map((button) => button.reply.title)
    ).toEqual(["Sí", "Siempre", "No"])
    await webhook(
      message("572222", {
        type: "interactive",
        interactive: {
          type: "button_reply",
          button_reply: interactive.action.buttons[0].reply
        }
      })
    )
    await graph.waitFor(
      (request) =>
        sent("572222")(request) &&
        (request.json as { text?: { body: string } }).text?.body === "Hecho."
    )
    expect(existsSync(path.join(userFiles(duena), "wa.txt"))).toBe(true)
  })

  it("lo de la bandeja de salida llega al chat «home»", async () => {
    pushOutbox(ana, "🔔 aviso de prueba")
    await gateway.drainOutbox()
    await graph.waitFor(
      (request) =>
        sent("571111")(request) &&
        (request.json as { text?: { body: string } }).text?.body ===
          "🔔 aviso de prueba"
    )
  })
})

describe("Discord (Gateway + REST)", () => {
  let discord: FakeServer
  let gateway: Gateway
  let next = 1
  const identify: unknown[] = []

  const posted =
    (channel: string, content?: RegExp | string) => (request: Recorded) =>
      request.method === "POST" &&
      request.path === `/api/v10/channels/${channel}/messages` &&
      (content === undefined ||
        (typeof content === "string"
          ? (request.json as { content: string }).content === content
          : content.test((request.json as { content: string }).content)))

  const dm = (author: string, channel: string, content: string, extra = {}) =>
    discord.sockets.at(-1)!.send({
      op: 0,
      s: ++next,
      t: "MESSAGE_CREATE",
      d: {
        id: `m${next}`,
        channel_id: channel,
        author: { id: author, username: `persona${author}` },
        content,
        ...extra
      }
    })

  beforeAll(async () => {
    discord = await fakeServer(
      (request) => {
        if (request.path === "/api/v10/users/@me") {
          return { json: { id: "999", username: "mayo-bot", bot: true } }
        }
        if (request.path === "/api/v10/gateway/bot") {
          return { json: { url: discord.wsUrl } }
        }
        if (/\/messages$/.test(request.path)) {
          return { json: { id: `msg${++next}` } }
        }
        if (request.method === "PATCH") return { json: {} }
        if (/\/typing$|\/callback$/.test(request.path)) {
          return { status: 204, body: "" }
        }
        return null
      },
      (socket) => {
        socket.send({ op: 10, d: { heartbeat_interval: 45_000 } })
        void socket
          .next((data) => (data as { op: number }).op === 2)
          .then((data) => {
            identify.push(data)
            socket.send({
              op: 0,
              s: 1,
              t: "READY",
              d: {
                session_id: "s1",
                resume_gateway_url: discord.wsUrl,
                user: { id: "999" }
              }
            })
          })
      }
    )
    closers.push(() => discord.close())
    gateway = new Gateway({
      channels: [
        new DiscordChannel({
          token: "token-discord",
          apiUrl: `${discord.url}/api/v10`
        })
      ],
      resolver,
      jobsEveryMs: 0,
      outboxEveryMs: 0
    })
    const { started } = await gateway.start()
    expect(started.map((item) => item.name)).toEqual(["mayo-bot"])
    closers.push(() => gateway.stop())
  })

  it("se presenta con el token y solo el intent de DMs", () => {
    expect(identify[0]).toMatchObject({
      op: 2,
      d: { token: "token-discord", intents: 4096 }
    })
    expect(getMeta("discordBotId")).toBe("999")
  })

  it("el código por DM une la cuenta; los servidores no cuentan", async () => {
    dm("u9", "g1", "hola", { guild_id: "guild" })
    const { code } = createPairing(ana)
    dm("u1", "dm1", code)
    const welcome = await discord.waitFor(posted("dm1", /^Listo, ana/))
    expect(welcome.headers.authorization).toBe("Bot token-discord")
    expect(discord.requests.some(posted("g1"))).toBe(false)

    useScript([{ text: "¡Hola desde Discord!" }])
    dm("u1", "dm1", "hola")
    await discord.waitFor(posted("dm1", "¡Hola desde Discord!"))
  })

  it("permisos con botones (components)", async () => {
    const { code } = createPairing(duena)
    dm("u2", "dm2", code)
    await discord.waitFor(posted("dm2", /^Listo/))
    useScript(writeFile("dc.txt"))
    dm("u2", "dm2", "crea dc.txt")
    const ask = await discord.waitFor(posted("dm2", /^¿Permitir\?/))
    const buttons = (
      ask.json as {
        components: {
          components: { label: string; custom_id: string; style: number }[]
        }[]
      }
    ).components[0].components
    expect(buttons.map((button) => button.label)).toEqual([
      "Sí",
      "Siempre",
      "No"
    ])
    discord.sockets.at(-1)!.send({
      op: 0,
      s: ++next,
      t: "INTERACTION_CREATE",
      d: {
        id: "i1",
        token: "tok",
        type: 3,
        channel_id: "dm2",
        user: { id: "u2", username: "duena" },
        message: { id: "mX" },
        data: { custom_id: buttons[0].custom_id }
      }
    })
    const callback = await discord.waitFor(
      (request) => request.path === "/api/v10/interactions/i1/tok/callback"
    )
    expect(callback.json).toEqual({ type: 6 })
    await discord.waitFor(posted("dm2", "Hecho."))
    expect(existsSync(path.join(userFiles(duena), "dc.txt"))).toBe(true)
    // El mensaje del permiso queda marcado.
    expect(
      discord.requests.some(
        (request) =>
          request.method === "PATCH" &&
          /^✓/.test((request.json as { content: string }).content)
      )
    ).toBe(true)
  })
})

describe("Slack (Socket Mode + Web API)", () => {
  let slack: FakeServer
  let gateway: Gateway
  let next = 1

  const posted =
    (channel: string, text?: RegExp | string) => (request: Recorded) => {
      if (request.path !== "/api/chat.postMessage") return false
      const body = request.json as { channel: string; text: string }
      return (
        body.channel === channel &&
        (text === undefined ||
          (typeof text === "string"
            ? body.text === text
            : text.test(body.text)))
      )
    }
  const envelope = (type: string, payload: unknown) => {
    const id = `e${++next}`
    slack.sockets.at(-1)!.send({ envelope_id: id, type, payload })
    return id
  }
  const im = (user: string, channel: string, text: string) =>
    envelope("events_api", {
      event: {
        type: "message",
        channel_type: "im",
        user,
        channel,
        text,
        ts: `${next}.0`
      }
    })

  beforeAll(async () => {
    slack = await fakeServer(
      (request) => {
        const method = request.path.replace("/api/", "")
        switch (method) {
          case "auth.test":
            return {
              json: {
                ok: true,
                user: "mayo",
                user_id: "UBOT",
                team_id: "T1",
                bot_id: "B1"
              }
            }
          case "bots.info":
            return { json: { ok: true, bot: { app_id: "A1" } } }
          case "apps.connections.open":
            return request.headers.authorization === "Bearer xapp-1-app"
              ? { json: { ok: true, url: `${slack.wsUrl}/link` } }
              : { json: { ok: false, error: "invalid_auth" } }
          case "users.info":
            return { json: { ok: true, user: { real_name: "Ana Slack" } } }
          case "chat.postMessage":
            return { json: { ok: true, ts: `${++next}.000` } }
          default:
            return { json: { ok: true } }
        }
      },
      (socket) => socket.send({ type: "hello" })
    )
    closers.push(() => slack.close())
    gateway = new Gateway({
      channels: [
        new SlackChannel({
          token: "xoxb-1-bot",
          appToken: "xapp-1-app",
          apiUrl: `${slack.url}/api`
        })
      ],
      resolver,
      jobsEveryMs: 0,
      outboxEveryMs: 0
    })
    await gateway.start()
    closers.push(() => gateway.stop())
  })

  it("cada sobre se confirma; el código une la cuenta", async () => {
    const { code } = createPairing(ana)
    const id = im("U1", "D1", code)
    await slack.sockets
      .at(-1)!
      .next((data) => (data as { envelope_id?: string }).envelope_id === id)
    const welcome = await slack.waitFor(posted("D1", /^Listo, ana/))
    expect(welcome.headers.authorization).toBe("Bearer xoxb-1-bot")
    expect(channelLinkOf("slack", "U1")?.name).toBe("Ana Slack")
    expect(getMeta("slackAppId")).toBe("A1")

    // Los comandos también con «!» (Slack se queda con los que empiezan con «/»).
    im("U1", "D1", "!status")
    await slack.waitFor(posted("D1", /^Modelo: anthropic:claude-test/))
  })

  it("permisos con botones de Block Kit", async () => {
    const { code } = createPairing(duena)
    im("U2", "D2", code)
    await slack.waitFor(posted("D2", /^Listo/))
    useScript(writeFile("sl.txt"))
    im("U2", "D2", "crea sl.txt")
    const ask = await slack.waitFor(posted("D2", /^¿Permitir\?/))
    const blocks = JSON.parse((ask.json as { blocks: string }).blocks) as {
      type: string
      elements?: { text: { text: string }; value: string }[]
    }[]
    const yes = blocks
      .find((block) => block.type === "actions")!
      .elements!.find((element) => element.text.text === "Sí")!
    envelope("interactive", {
      type: "block_actions",
      user: { id: "U2" },
      channel: { id: "D2" },
      container: { message_ts: "5.000", channel_id: "D2" },
      actions: [{ action_id: yes.value, value: yes.value }]
    })
    await slack.waitFor(posted("D2", "Hecho."))
    expect(existsSync(path.join(userFiles(duena), "sl.txt"))).toBe(true)
    expect(
      slack.requests.some(
        (request) =>
          request.path === "/api/chat.update" &&
          /^✓/.test((request.json as { text: string }).text)
      )
    ).toBe(true)
  })
})

describe("Correo (IMAP + SMTP)", () => {
  class FakeMailbox implements Mailbox {
    inbox: MailIn[] = []
    sent: MailOut[] = []
    private uid = 1
    async connect() {}
    async unseen() {
      return this.inbox.splice(0)
    }
    async markSeen() {}
    async send(mail: MailOut) {
      this.sent.push(mail)
      return `<out${this.uid++}@mayo>`
    }
    close() {}
    deliver(mail: Partial<MailIn> & { from: string }) {
      this.inbox.push({
        uid: String(this.uid++),
        fromName: "",
        subject: "",
        text: "",
        references: [],
        automatic: false,
        attachments: [],
        authResults: [
          `mx.ejemplo.com; dkim=pass header.d=${mail.from.split("@")[1]}; dmarc=pass header.from=${mail.from.split("@")[1]}`
        ],
        messageId: `<in${this.uid}@ejemplo.com>`,
        ...mail
      })
    }
  }
  const mailbox = new FakeMailbox()
  const channel = new EmailChannel({
    address: "mayo@servidor.com",
    mailbox,
    pollSeconds: 0
  })
  let gateway: Gateway

  beforeAll(async () => {
    gateway = new Gateway({
      channels: [channel],
      resolver,
      jobsEveryMs: 0,
      outboxEveryMs: 0
    })
    await gateway.start()
    closers.push(() => gateway.stop())
  })

  it("sin DKIM/DMARC válidos no entra (ni con el código)", async () => {
    const { code } = createPairing(ana)
    mailbox.deliver({
      from: "ana@ejemplo.com",
      subject: code,
      authResults: ["mx.ejemplo.com; spf=fail; dkim=none"]
    })
    await channel.check()
    expect(channelLinkOf("email", "ana@ejemplo.com")).toBeNull()
    expect(mailbox.sent).toEqual([])
  })

  it("el código en el asunto une la dirección; responde en el mismo hilo", async () => {
    const { code } = createPairing(ana)
    mailbox.deliver({ from: "Ana@Ejemplo.com", fromName: "Ana", subject: code })
    await channel.check()
    expect(mailbox.sent.at(-1)?.text).toMatch(/^Listo, ana/)
    expect(channelLinkOf("email", "ana@ejemplo.com")?.userId).toBe(ana)

    useScript([{ text: "¡Hola por correo!" }])
    mailbox.deliver({
      from: "ana@ejemplo.com",
      subject: "Una pregunta",
      text: "hola\n\nEl lun, 12 oct 2026, Mayo escribió:\n> algo viejo",
      messageId: "<pregunta@ejemplo.com>"
    })
    await channel.check()
    await until(() => mailbox.sent.at(-1)?.text === "¡Hola por correo!")
    expect(mailbox.sent.at(-1)).toMatchObject({
      to: "ana@ejemplo.com",
      subject: "Re: Una pregunta",
      inReplyTo: "<pregunta@ejemplo.com>"
    })
  })

  it("los permisos se responden con «sí»", async () => {
    const { code } = createPairing(duena)
    mailbox.deliver({ from: "duena@ejemplo.com", subject: code })
    await channel.check()
    useScript(writeFile("mail.txt"))
    mailbox.deliver({
      from: "duena@ejemplo.com",
      subject: "tarea",
      text: "crea mail.txt"
    })
    await channel.check()
    await until(() => /^¿Permitir\?/.test(mailbox.sent.at(-1)?.text ?? ""))
    expect(mailbox.sent.at(-1)?.text).toMatch(
      /Responde «sí», «siempre» o «no»\.$/
    )
    mailbox.deliver({
      from: "duena@ejemplo.com",
      subject: "Re: tarea",
      text: "Sí.\n\nOn Mon, Oct 12, 2026 Mayo wrote:\n> ¿Permitir?"
    })
    await channel.check()
    await until(() => mailbox.sent.at(-1)?.text === "Hecho.")
    expect(existsSync(path.join(userFiles(duena), "mail.txt"))).toBe(true)
  })

  it("las respuestas automáticas no cuentan", async () => {
    const before = mailbox.sent.length
    mailbox.deliver({
      from: "ana@ejemplo.com",
      subject: "Fuera de la oficina",
      text: "vuelvo el lunes",
      automatic: true
    })
    await channel.check()
    expect(mailbox.sent.length).toBe(before)
  })

  it("DKIM/DMARC: solo vale el Authentication-Results de tu servidor", () => {
    const forged =
      "mx.atacante.com; dkim=pass header.d=ejemplo.com; dmarc=pass header.from=ejemplo.com"
    const mine = "mx.google.com; dkim=none; dmarc=fail header.from=ejemplo.com"
    // El de arriba es el del último salto (tu servidor): el falso de abajo no cuenta.
    expect(senderAuthenticated("a@ejemplo.com", [mine, forged])).toBe(false)
    expect(
      senderAuthenticated("a@ejemplo.com", [forged], "mx.google.com")
    ).toBe(false)
    expect(
      senderAuthenticated(
        "a@ejemplo.com",
        ["mx.google.com; dkim=pass header.i=@ejemplo.com"],
        "mx.google.com"
      )
    ).toBe(true)
    // DKIM de otro dominio no alcanza.
    expect(
      senderAuthenticated("a@ejemplo.com", ["mx; dkim=pass header.d=otro.com"])
    ).toBe(false)
    expect(
      stripQuoted("sí\r\n\r\nEl mar, 13 oct, Mayo escribió:\r\n> ¿Permitir?")
    ).toBe("sí")
  })

  it("SMTP de verdad con nodemailer (servidor falso)", async () => {
    const received: string[] = []
    const smtp = createTcpServer((socket) => {
      let data = false
      let buffer = ""
      socket.write("220 falso ESMTP\r\n")
      socket.on("data", (chunk) => {
        buffer += chunk.toString("utf8")
        if (data) {
          const end = buffer.indexOf("\r\n.\r\n")
          if (end === -1) return
          received.push(buffer.slice(0, end))
          buffer = buffer.slice(end + 5)
          data = false
          socket.write("250 OK\r\n")
        }
        let at: number
        while (!data && (at = buffer.indexOf("\r\n")) !== -1) {
          const line = buffer.slice(0, at)
          buffer = buffer.slice(at + 2)
          if (/^EHLO/i.test(line))
            socket.write("250-falso\r\n250-AUTH PLAIN LOGIN\r\n250 OK\r\n")
          else if (/^AUTH/i.test(line)) socket.write("235 OK\r\n")
          else if (/^DATA/i.test(line)) {
            data = true
            socket.write("354 dale\r\n")
          } else if (/^QUIT/i.test(line)) socket.end("221 chao\r\n")
          else socket.write("250 OK\r\n")
        }
      })
    })
    await new Promise<void>((resolve) => smtp.listen(0, "127.0.0.1", resolve))
    try {
      const real = new ImapSmtpMailbox({
        address: "mayo@servidor.com",
        user: "mayo@servidor.com",
        password: "clave",
        imapHost: "127.0.0.1",
        imapPort: 1,
        imapSecure: false,
        smtpHost: "127.0.0.1",
        smtpPort: (smtp.address() as AddressInfo).port,
        smtpSecure: false
      })
      await real.send({
        to: "ana@ejemplo.com",
        subject: "Re: hola",
        text: "respuesta",
        inReplyTo: "<x@ejemplo.com>"
      })
      real.close()
      expect(received[0]).toMatch(/Subject: Re: hola/)
      expect(received[0]).toMatch(/In-Reply-To: <x@ejemplo.com>/)
      expect(received[0]).toMatch(/Auto-Submitted: auto-replied/)
    } finally {
      smtp.close()
    }
  })
})

describe("secretos de los canales", () => {
  it("van sellados en gateway.db y el entorno gana", () => {
    const token = `${"a".repeat(24)}.${"b".repeat(6)}.${"c".repeat(27)}`
    saveChannelSecret("discord", token)
    const db = path.join(process.env.MAYO_HOME!, "server", "gateway.db")
    mkdirSync(path.dirname(db), { recursive: true })
    const raw = readFileSync(db).toString("latin1")
    expect(raw).not.toContain(token)
    expect(channelSecret("discord", "token")).toBe(token)
    process.env.DISCORD_BOT_TOKEN = "del-entorno"
    try {
      expect(channelSecret("discord", "token")).toBe("del-entorno")
    } finally {
      delete process.env.DISCORD_BOT_TOKEN
    }
    expect(() => saveChannelSecret("slack", "no-es-xoxb")).toThrow(/xoxb-/)
    saveChannelConfig("email", {
      imapHost: "imap.ejemplo.com",
      imapPort: "993"
    })
    expect(missingFor("email")).toEqual(["password", "address", "smtpHost"])
  })
})
