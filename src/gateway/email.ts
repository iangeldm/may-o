import { ImapFlow } from "imapflow"
import { simpleParser } from "mailparser"
import nodemailer from "nodemailer"
import { type Channel, type ChannelHandlers, logError, sleep } from "./channel"
import { setMeta } from "./links"

/*
 * El correo como canal: IMAP (IDLE + revisar cada tanto) para leer y SMTP
 * para responder, con imapflow, mailparser y nodemailer. Solo cuentan los
 * remitentes emparejados (mandan el código en el asunto o en la primera
 * línea), y solo si su servidor firmó el correo: el «De:» se falsifica
 * fácil, así que se exige DKIM o DMARC válidos en el Authentication-Results
 * que puso TU servidor de correo (el primero, o el de `authServId`). A los
 * desconocidos no se les contesta (nada de rebotes a spam).
 *
 * Sin botones: los permisos se responden con «sí», «siempre» o «no» en la
 * primera línea de la respuesta; lo citado (> …, «El … escribió:») no cuenta.
 */

/** Un correo ya leído. */
export interface MailIn {
  uid: string
  from: string
  fromName: string
  subject: string
  text: string
  messageId?: string
  references: string[]
  /** Los Authentication-Results, del más nuevo (arriba) al más viejo. */
  authResults: string[]
  /** Auto-Submitted / Precedence: respuestas automáticas, listas. */
  automatic: boolean
  attachments: { name: string; data: Buffer }[]
}

export interface MailOut {
  to: string
  subject: string
  text: string
  inReplyTo?: string
  references?: string[]
}

/** Lo que el canal necesita de un buzón (IMAP + SMTP, o uno falso en las pruebas). */
export interface Mailbox {
  connect: (onNew: () => void) => Promise<void>
  unseen: () => Promise<MailIn[]>
  markSeen: (uid: string) => Promise<void>
  send: (mail: MailOut) => Promise<string>
  close: () => void
}

export interface EmailOptions {
  address: string
  mailbox: Mailbox
  pollSeconds?: number
  authServId?: string
  trustUnauthenticated?: boolean
}

/** ¿El servidor que recibió el correo dice que el remitente es quien dice ser? */
export function senderAuthenticated(
  from: string,
  authResults: string[],
  authServId?: string
): boolean {
  const domain = from.split("@")[1]?.toLowerCase()
  if (!domain) return false
  // Solo el que puso tu servidor: el de authServId, o el primero (el último salto).
  const trusted = authServId
    ? authResults.filter((line) =>
        line.trim().toLowerCase().startsWith(authServId.toLowerCase())
      )
    : authResults.slice(0, 1)
  const aligned = (value: string | undefined) => {
    const host = value?.replace(/^@/, "").replace(/.*@/, "").toLowerCase()
    return Boolean(host) && (host === domain || domain.endsWith(`.${host}`))
  }
  for (const line of trusted) {
    for (const clause of line.split(";")) {
      const dmarc = /\bdmarc=pass\b/i.test(clause)
      const dkim = /\bdkim=pass\b/i.test(clause)
      if (!dmarc && !dkim) continue
      const headerFrom = /\bheader\.from=([^\s;]+)/i.exec(clause)?.[1]
      const headerD = /\bheader\.(?:d|i)=([^\s;]+)/i.exec(clause)?.[1]
      if (dmarc && (!headerFrom || aligned(headerFrom))) return true
      if (dkim && aligned(headerD)) return true
    }
  }
  return false
}

/** Lo que escribió la persona, sin lo citado ni la firma. */
export function stripQuoted(text: string): string {
  const out: string[] = []
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    if (
      /^\s*>/.test(line) ||
      /^\s*(On|El)\s.+(wrote|escribió)\s*:\s*$/i.test(line) ||
      /^\s*-{2,}\s*(Original Message|Mensaje original)/i.test(line) ||
      /^\s*_{8,}\s*$/.test(line) ||
      /^\s*(From|De):\s.+/i.test(line) ||
      /^-- $/.test(line)
    ) {
      break
    }
    out.push(line)
  }
  return out.join("\n").trim()
}

const reSubject = (subject: string) =>
  subject.replace(/^\s*((re|fw|fwd|rv|aw)\s*:\s*)+/i, "").trim()

interface Thread {
  subject: string
  messageId?: string
  references: string[]
}

export class EmailChannel implements Channel {
  readonly id = "email" as const
  readonly label = "Correo"
  readonly maxButtons = 0
  readonly pairHint = "el CODIGO en el asunto"
  readonly replyToStrangers = false
  private timer: NodeJS.Timeout | null = null
  private busy = false
  private again = false
  private readonly threads = new Map<string, Thread>()
  private handlers: ChannelHandlers | null = null

  constructor(private readonly options: EmailOptions) {}

  async start(handlers: ChannelHandlers) {
    this.handlers = handlers
    await this.options.mailbox.connect(() => void this.check())
    setMeta("emailAddress", this.options.address)
    void this.check()
    const every = (this.options.pollSeconds ?? 60) * 1000
    if (every > 0) this.timer = setInterval(() => void this.check(), every)
    return { name: this.options.address }
  }

  stop() {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.options.mailbox.close()
  }

  /** Lee lo nuevo (también lo usan las pruebas). */
  async check() {
    if (this.busy) {
      this.again = true
      return
    }
    this.busy = true
    try {
      do {
        this.again = false
        for (const mail of await this.options.mailbox.unseen()) {
          // Visto antes de nada: un correo que falla no se repite sin fin.
          await this.options.mailbox.markSeen(mail.uid)
          await this.receive(mail).catch((error) => logError("email", error))
        }
      } while (this.again)
    } catch (error) {
      logError("email", error)
    } finally {
      this.busy = false
    }
  }

  private async receive(mail: MailIn) {
    const from = mail.from.trim().toLowerCase()
    if (!from || from === this.options.address.toLowerCase()) return
    if (mail.automatic) return
    if (
      !this.options.trustUnauthenticated &&
      !senderAuthenticated(from, mail.authResults, this.options.authServId)
    ) {
      logError(
        "email",
        new Error(`correo de ${from} sin DKIM/DMARC válidos: ignorado.`)
      )
      return
    }
    this.threads.set(from, {
      subject: reSubject(mail.subject) || "May-O",
      messageId: mail.messageId,
      references: [
        ...mail.references,
        ...(mail.messageId ? [mail.messageId] : [])
      ].slice(-10)
    })
    const text = stripQuoted(mail.text)
    await this.handlers?.message({
      senderId: from,
      chatId: from,
      senderName: mail.fromName || from,
      private: true,
      text,
      codeIn: [reSubject(mail.subject), text.split("\n")[0] ?? ""],
      files: mail.attachments.length
        ? mail.attachments.map((file) => ({
            name: file.name,
            download: async () => file.data
          }))
        : undefined
    })
  }

  async send(chatId: string, text: string) {
    const thread = this.threads.get(chatId)
    const first = text.split("\n")[0]?.slice(0, 60) || "May-O"
    return this.options.mailbox.send({
      to: chatId,
      subject: thread ? `Re: ${thread.subject}` : `May-O: ${first}`,
      text,
      inReplyTo: thread?.messageId,
      references: thread?.references
    })
  }
}

// --- IMAP + SMTP de verdad -------------------------------------------------------

export interface ImapSmtpOptions {
  address: string
  user: string
  password: string
  imapHost: string
  imapPort: number
  imapSecure: boolean
  smtpHost: string
  smtpPort: number
  smtpSecure: boolean
}

/** El buzón con imapflow (IDLE solo) y nodemailer; se reconecta si se cae. */
export class ImapSmtpMailbox implements Mailbox {
  private client: ImapFlow | null = null
  private stopped = false
  private readonly transport: ReturnType<typeof nodemailer.createTransport>

  constructor(private readonly options: ImapSmtpOptions) {
    this.transport = nodemailer.createTransport({
      host: options.smtpHost,
      port: options.smtpPort,
      secure: options.smtpSecure,
      auth: { user: options.user, pass: options.password }
    })
  }

  async connect(onNew: () => void) {
    const client = new ImapFlow({
      host: this.options.imapHost,
      port: this.options.imapPort,
      secure: this.options.imapSecure,
      auth: { user: this.options.user, pass: this.options.password },
      logger: false
    })
    await client.connect()
    await client.mailboxOpen("INBOX")
    client.on("exists", () => onNew())
    client.on("error", (error: Error) => logError("email", error))
    client.on("close", () => {
      if (this.stopped) return
      void (async () => {
        for (let attempt = 0; !this.stopped; attempt++) {
          await sleep(Math.min(60_000, 2000 * 2 ** attempt))
          try {
            await this.connect(onNew)
            onNew()
            return
          } catch (error) {
            logError("email", error)
          }
        }
      })()
    })
    this.client = client
  }

  async unseen(): Promise<MailIn[]> {
    const client = this.client
    if (!client?.usable) return []
    const uids = (await client.search({ seen: false }, { uid: true })) || []
    const mails: MailIn[] = []
    for (const uid of uids.slice(0, 20)) {
      const message = await client.fetchOne(
        String(uid),
        { source: true },
        { uid: true }
      )
      if (!message || !message.source) continue
      const parsed = await simpleParser(message.source)
      const header = (key: string) =>
        parsed.headerLines
          .filter((line) => line.key === key)
          .map((line) =>
            line.line.replace(/^[^:]+:\s*/, "").replace(/\r?\n\s+/g, " ")
          )
      const auto = header("auto-submitted")[0]
      const precedence = header("precedence")[0]
      const sender = parsed.from?.value[0]
      const references = parsed.references
      mails.push({
        uid: String(uid),
        from: sender?.address ?? "",
        fromName: sender?.name ?? "",
        subject: parsed.subject ?? "",
        text: parsed.text ?? "",
        messageId: parsed.messageId,
        references: Array.isArray(references)
          ? references
          : references
            ? [references]
            : [],
        authResults: header("authentication-results"),
        automatic:
          Boolean(auto && !/^no$/i.test(auto.trim())) ||
          /^(bulk|list|junk)$/i.test((precedence ?? "").trim()),
        attachments: parsed.attachments
          .filter((file) => file.size <= 25_000_000)
          .map((file) => ({
            name: file.filename ?? "adjunto",
            data: file.content
          }))
      })
    }
    return mails
  }

  async markSeen(uid: string) {
    await this.client?.messageFlagsAdd(uid, ["\\Seen"], { uid: true })
  }

  async send(mail: MailOut) {
    const info = await this.transport.sendMail({
      from: this.options.address,
      to: mail.to,
      subject: mail.subject,
      text: mail.text,
      inReplyTo: mail.inReplyTo,
      references: mail.references,
      headers: { "Auto-Submitted": "auto-replied" }
    })
    return info.messageId
  }

  close() {
    this.stopped = true
    void this.client?.logout().catch(() => undefined)
    this.transport.close()
  }
}
