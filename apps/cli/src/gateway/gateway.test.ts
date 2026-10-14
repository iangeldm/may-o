import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync
} from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import { closeStores } from "@may-o/agent"
import { type ScriptStep, scriptedModel } from "@may-o/agent/testing"
import type { ResolvedModel } from "../models"
import { spaceFor } from "../server/space"
import { addUser, listUsers, userFiles } from "../server/users"
import { forgetMasterKey } from "../server/vault"
import { Gateway } from "./gateway"
import { closeLinks, createPairing, linkOf, linksOf } from "./links"
import {
  type Buttons,
  type TelegramBot,
  type TgMessage,
  split
} from "./telegram"

/*
 * El gateway con un bot de mentira (lo que mandaría a Telegram queda en
 * `sent`) y el modelo guionado. Sin red.
 */

interface Sent {
  chatId: number
  text: string
  buttons?: Buttons
  id: number
}

class FakeBot {
  sent: Sent[] = []
  edits: { id: number; text: string }[] = []
  private next = 1
  async getMe() {
    return { id: 1, first_name: "Mayo", username: "mayo_test_bot" }
  }
  async getUpdates() {
    return []
  }
  async setCommands() {}
  async typing() {}
  async answer() {}
  async send(chatId: number, text: string, buttons?: Buttons) {
    const id = this.next++
    this.sent.push({ chatId, text, buttons, id })
    return id
  }
  async edit(_chatId: number, id: number, text: string) {
    this.edits.push({ id, text })
  }
  async download() {
    return { data: Buffer.from("contenido"), path: "photos/file_1.jpg" }
  }
  last(chatId: number) {
    return this.sent.filter((item) => item.chatId === chatId).at(-1)
  }
  texts(chatId: number) {
    return this.sent
      .filter((item) => item.chatId === chatId)
      .map((item) => item.text)
  }
}

const root = mkdtempSync(path.join(os.tmpdir(), "mayo-gateway-"))
let bot: FakeBot
let gateway: Gateway
let model = scriptedModel([{ text: "hola" }])
const useScript = (steps: ScriptStep[]) => {
  model = scriptedModel(steps)
}
let duena = ""
let ana = ""

beforeAll(() => {
  process.env.MAYO_HOME = path.join(root, "home")
  forgetMasterKey()
  duena = addUser("duena", "admin").user.id
  ana = addUser("ana").user.id
})

beforeEach(() => {
  bot = new FakeBot()
  gateway = new Gateway({
    bot: bot as unknown as TelegramBot,
    jobsEveryMs: 0,
    transcribe: async () => "recuérdame comprar pan",
    resolver: () => async (id) =>
      ({
        model,
        id,
        source: "anthropic",
        modelId: "claude-test",
        direct: true
      }) satisfies ResolvedModel
  })
})

afterAll(() => {
  closeLinks()
  closeStores()
  rmSync(root, { recursive: true, force: true })
})

let messageId = 1
function message(
  telegramId: number,
  text: string,
  extra: Partial<TgMessage> = {}
): TgMessage {
  return {
    message_id: messageId++,
    chat: { id: telegramId, type: "private" },
    from: { id: telegramId, first_name: `persona${telegramId}` },
    text,
    ...extra
  }
}

function press(telegramId: number, data: string) {
  return gateway.handle(undefined, {
    id: `cb${messageId++}`,
    from: { id: telegramId, first_name: "x" },
    message: { message_id: 999, chat: { id: telegramId, type: "private" } },
    data
  })
}

async function pair(telegramId: number, userId: string) {
  const { code } = createPairing(userId)
  await gateway.handle(message(telegramId, `/start ${code}`))
  const user = listUsers().find((item) => item.id === userId)!
  spaceFor(user).saveSettings({ model: "anthropic:claude-test" })
}

describe("emparejamiento", () => {
  it("a quien no está unido le explica cómo; el código une su Telegram", async () => {
    await gateway.handle(message(100, "hola"))
    expect(bot.last(100)?.text).toMatch(/\/start CODIGO/)

    const { code } = createPairing(ana)
    await gateway.handle(message(100, `/start ${code}`))
    expect(bot.last(100)?.text).toMatch(/^Listo, ana/)
    expect(linkOf(100)?.userId).toBe(ana)
    // El primero recibe los trabajos programados.
    expect(linkOf(100)?.home).toBe(true)
  })

  it("un código sirve una vez; 5 fallos bloquean", async () => {
    const { code } = createPairing(ana)
    await gateway.handle(message(200, code))
    expect(linkOf(200)?.userId).toBe(ana)
    await gateway.handle(message(201, code))
    expect(bot.last(201)?.text).toMatch(/quedan 4/)
    for (let i = 0; i < 4; i++) await gateway.handle(message(201, "ZZZZZZZZ"))
    expect(bot.last(201)?.text).toMatch(/Espera una hora/)
    // Bloqueado: ni un código bueno entra.
    const fresh = createPairing(ana)
    await gateway.handle(message(201, `/start ${fresh.code}`))
    expect(linkOf(201)).toBeNull()
  })

  it("los grupos no cuentan", async () => {
    await gateway.handle({
      ...message(300, "hola"),
      chat: { id: -5, type: "group" }
    })
    expect(bot.sent).toEqual([])
  })
})

describe("conversación", () => {
  it("responde el texto del agente", async () => {
    await pair(400, ana)
    useScript([{ text: "¡Hola desde Telegram!" }])
    await gateway.handle(message(400, "hola"))
    expect(bot.texts(400)).toContain("¡Hola desde Telegram!")
  })

  it("permisos con botones: «Sí» corre el comando y sigue", async () => {
    await pair(500, duena)
    useScript([
      {
        tools: [
          {
            name: "sh_run",
            input: {
              command: `node -e "require('fs').writeFileSync('tg.txt','1')"`
            }
          }
        ]
      },
      { text: "Hecho." }
    ])
    await gateway.handle(message(500, "crea tg.txt"))
    const prompt = bot.last(500)!
    expect(prompt.text).toMatch(/^¿Permitir\?/)
    const yes = prompt.buttons!.flat().find((button) => button.text === "Sí")!
    await press(500, yes.data)
    expect(bot.texts(500)).toContain("Hecho.")
    expect(existsSync(path.join(userFiles(duena), "tg.txt"))).toBe(true)
    // El mensaje del permiso queda marcado.
    expect(bot.edits.some((edit) => edit.text.startsWith("✓"))).toBe(true)
  })

  it("clarify con botones", async () => {
    await pair(600, ana)
    useScript([
      {
        tools: [
          {
            name: "clarify",
            input: {
              questions: [
                {
                  question: "¿Formato?",
                  options: [{ label: "PDF" }, { label: "Word" }]
                }
              ]
            }
          }
        ]
      },
      { text: "Va en PDF." }
    ])
    await gateway.handle(message(600, "haz el informe"))
    const prompt = bot.last(600)!
    expect(prompt.text).toBe("¿Formato?")
    await press(600, prompt.buttons![0][0].data)
    expect(bot.texts(600)).toContain("Va en PDF.")
  })

  it("/new, /model y /sethome", async () => {
    await pair(700, ana)
    const before = linkOf(700)!.threadId
    await gateway.handle(message(700, "/new"))
    expect(linkOf(700)!.threadId).not.toBe(before)
    await gateway.handle(message(700, "/model anthropic:otro"))
    expect(bot.last(700)?.text).toBe("Modelo: anthropic:otro")
    await gateway.handle(message(700, "/sethome"))
    expect(
      linksOf(ana)
        .filter((item) => item.home)
        .map((item) => item.telegramId)
    ).toEqual([700])
  })

  it("fotos y archivos van a su carpeta; las notas de voz se transcriben", async () => {
    await pair(800, ana)
    useScript([{ text: "Recibido." }])
    await gateway.handle(
      message(800, "", {
        text: undefined,
        caption: "mira esto",
        photo: [{ file_id: "f1", width: 100 }]
      })
    )
    const saved = readdirSync(path.join(userFiles(ana), "telegram"))
    expect(saved.length).toBe(1)
    expect(
      readFileSync(path.join(userFiles(ana), "telegram", saved[0]), "utf8")
    ).toBe("contenido")

    await gateway.handle(
      message(800, "", { text: undefined, voice: { file_id: "v1" } })
    )
    expect(bot.texts(800)).toContain("🎤 «recuérdame comprar pan»")
  })
})

describe("trabajos programados", () => {
  it("el resultado llega al chat de /sethome", async () => {
    await pair(900, duena)
    await gateway.handle(message(900, "/sethome"))
    const user = listUsers().find((item) => item.id === duena)!
    const past = new Date(Date.now() - 60_000).toISOString()
    const job = {
      id: "job-1",
      title: "Resumen",
      prompt: "Resume el día",
      schedule: { kind: "every", expression: "every 1d", label: "cada 1 días" },
      profile: "asistente",
      skills: [],
      preScript: null,
      workspace: null,
      deliver: "notify",
      enabled: true,
      createdAt: past,
      nextRun: past,
      lastRun: null,
      lastStatus: null,
      threadId: null,
      model: "anthropic:claude-test"
    }
    spaceFor(user).store.saveJob(job)
    useScript([{ text: "Hoy no pasó nada raro." }])
    await gateway.runJobs()
    expect(bot.last(900)?.text).toBe("⏰ Resumen\n\nHoy no pasó nada raro.")
    // Ya corrió: no se repite.
    await gateway.runJobs()
    expect(bot.texts(900).filter((text) => text.startsWith("⏰"))).toHaveLength(
      1
    )
  })
})

describe("telegram", () => {
  it("parte los textos largos en un salto de línea", () => {
    const text = `${"a".repeat(3000)}\n${"b".repeat(3000)}`
    expect(split(text).map((piece) => piece.length)).toEqual([3000, 3000])
    expect(split("corto")).toEqual(["corto"])
  })
})
