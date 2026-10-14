import { randomInt } from "node:crypto"
import { mkdirSync } from "node:fs"
import path from "node:path"
import { DatabaseSync } from "node:sqlite"
import { serverDir } from "../server/users"
import type { ChannelId } from "./channel"

/*
 * Quién de cada canal (Telegram, WhatsApp, Discord, Slack, correo) es quién
 * en el servidor. Cada persona pide su código (POST /v1/<canal>/pair) y se lo
 * manda al bot (`/start CODIGO` en Telegram; el código solo en los demás).
 * Como el emparejamiento de Hermes (gateway/pairing.py), pero lo pide la
 * persona y no lo aprueba la dueña:
 *
 *   - 8 caracteres sin los que se confunden (0/O, 1/I/L), vence en 1 hora
 *   - como mucho 3 pendientes por persona; sirven en cualquier canal
 *   - 5 códigos fallidos desde una cuenta = 1 hora bloqueada
 *
 * Vive en <home>/server/gateway.db (SQLite, WAL): `mayo serve` crea los
 * códigos y `mayo gateway` los usa, aunque sean dos procesos. También van
 * aquí la bandeja de entrada (lo que `serve` recibe por webhook para el
 * gateway, p. ej. WhatsApp) y la de salida (lo que el gateway entrega en el
 * canal «home» de una persona, p. ej. el resultado de un webhook).
 */

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
export const CODE_TTL_MS = 60 * 60 * 1000
const MAX_PENDING = 3
const MAX_FAILS = 5
const BLOCK_MS = 60 * 60 * 1000
const OUTBOX_TTL_MS = 24 * 60 * 60 * 1000

export interface ChannelLink {
  channel: ChannelId
  /** La cuenta en esa plataforma (id de Telegram, número, correo…). */
  externalId: string
  userId: string
  /** Dónde se le escribe. */
  chatId: string
  /** La conversación activa en ese chat. */
  threadId: string | null
  /** ¿Aquí llegan los trabajos programados y los webhooks? (/sethome; uno por persona) */
  home: boolean
  name: string
  linkedAt: string
}

/** La forma de antes (solo Telegram), para quien ya la usaba. */
export interface TelegramLink {
  telegramId: number
  userId: string
  chatId: number
  threadId: string | null
  home: boolean
  name: string
  linkedAt: string
}

const SCHEMA = `
create table if not exists meta(key text primary key, value text);
create table if not exists pairings(code text primary key, user_id text not null, expires_at integer not null);
create table if not exists channel_links(
  channel text not null, external_id text not null, user_id text not null, chat_id text not null,
  thread_id text, home integer not null default 0, name text not null, linked_at text not null,
  primary key (channel, external_id));
create table if not exists channel_fails(
  channel text not null, external_id text not null, count integer not null, until integer not null,
  primary key (channel, external_id));
create table if not exists inbox(id integer primary key autoincrement, channel text not null, payload text not null, created_at integer not null);
create table if not exists outbox(id integer primary key autoincrement, user_id text not null, text text not null, created_at integer not null);
`

let db: DatabaseSync | null = null
let dbFile = ""

function open(): DatabaseSync {
  const file = path.join(serverDir(), "gateway.db")
  if (db && dbFile === file) return db
  db?.close()
  mkdirSync(serverDir(), { recursive: true })
  db = new DatabaseSync(file)
  db.exec("pragma journal_mode = wal; pragma busy_timeout = 3000;")
  db.exec(SCHEMA)
  migrate(db)
  dbFile = file
  return db
}

/** Las tablas de antes (solo Telegram) pasan a las de todos los canales. */
function migrate(base: DatabaseSync) {
  const has = (table: string) =>
    Boolean(
      base
        .prepare(
          "select name from sqlite_master where type = 'table' and name = ?"
        )
        .get(table)
    )
  if (!has("links") && !has("fails")) return
  base.exec("begin immediate")
  try {
    if (has("links")) {
      base.exec(`insert or ignore into channel_links
        select 'telegram', cast(telegram_id as text), user_id, cast(chat_id as text), thread_id, home, name, linked_at from links;
        drop table links;`)
    }
    if (has("fails")) {
      base.exec(`insert or ignore into channel_fails
        select 'telegram', cast(telegram_id as text), count, until from fails;
        drop table fails;`)
    }
    base.exec("commit")
  } catch (error) {
    base.exec("rollback")
    throw error
  }
}

/** Cierra la base (pruebas). */
export function closeLinks() {
  db?.close()
  db = null
}

export function getMeta(key: string): string | null {
  const row = open()
    .prepare("select value from meta where key = ?")
    .get(key) as { value: string } | undefined
  return row?.value ?? null
}

export function setMeta(key: string, value: string) {
  open()
    .prepare(
      "insert into meta(key, value) values (?, ?) on conflict(key) do update set value = excluded.value"
    )
    .run(key, value)
}

export function deleteMeta(key: string) {
  open().prepare("delete from meta where key = ?").run(key)
}

// --- Códigos -------------------------------------------------------------------

/** Un código nuevo para esa persona. */
export function createPairing(userId: string, now = Date.now()) {
  const base = open()
  base.prepare("delete from pairings where expires_at < ?").run(now)
  const pending = base
    .prepare(
      "select code from pairings where user_id = ? order by expires_at asc"
    )
    .all(userId) as { code: string }[]
  for (const old of pending.slice(
    0,
    Math.max(0, pending.length - MAX_PENDING + 1)
  )) {
    base.prepare("delete from pairings where code = ?").run(old.code)
  }
  const code = Array.from(
    { length: 8 },
    () => ALPHABET[randomInt(ALPHABET.length)]
  ).join("")
  const expiresAt = now + CODE_TTL_MS
  base
    .prepare("insert into pairings(code, user_id, expires_at) values (?, ?, ?)")
    .run(code, userId, expiresAt)
  return { code, expiresAt: new Date(expiresAt).toISOString() }
}

export type PairResult =
  | { ok: true; userId: string }
  | { ok: false; reason: "blocked" | "invalid"; left?: number }

/** Usa un código desde una cuenta de un canal (cuenta los fallos). */
export function consumeCode(
  channel: ChannelId,
  externalId: string,
  rawCode: string,
  now = Date.now()
): PairResult {
  const base = open()
  if (isChannelBlocked(channel, externalId, now)) {
    return { ok: false, reason: "blocked" }
  }
  const code = rawCode.trim().toUpperCase()
  const row = base
    .prepare("select user_id, expires_at from pairings where code = ?")
    .get(code) as { user_id: string; expires_at: number } | undefined
  if (row && row.expires_at >= now) {
    base.prepare("delete from pairings where code = ?").run(code)
    base
      .prepare(
        "delete from channel_fails where channel = ? and external_id = ?"
      )
      .run(channel, externalId)
    return { ok: true, userId: row.user_id }
  }
  const fail = base
    .prepare(
      "select count from channel_fails where channel = ? and external_id = ?"
    )
    .get(channel, externalId) as { count: number } | undefined
  const count = (fail?.count ?? 0) + 1
  base
    .prepare(
      `insert into channel_fails(channel, external_id, count, until) values (?, ?, ?, ?)
       on conflict(channel, external_id) do update set count = excluded.count, until = excluded.until`
    )
    .run(channel, externalId, count, count >= MAX_FAILS ? now + BLOCK_MS : 0)
  return count >= MAX_FAILS
    ? { ok: false, reason: "blocked" }
    : { ok: false, reason: "invalid", left: MAX_FAILS - count }
}

export function isChannelBlocked(
  channel: ChannelId,
  externalId: string,
  now = Date.now()
): boolean {
  const row = open()
    .prepare(
      "select count, until from channel_fails where channel = ? and external_id = ?"
    )
    .get(channel, externalId) as { count: number; until: number } | undefined
  if (!row || row.count < MAX_FAILS) return false
  if (row.until > now) return true
  open()
    .prepare("delete from channel_fails where channel = ? and external_id = ?")
    .run(channel, externalId)
  return false
}

// --- Cuentas unidas ------------------------------------------------------------

type Row = {
  channel: ChannelId
  external_id: string
  user_id: string
  chat_id: string
  thread_id: string | null
  home: number
  name: string
  linked_at: string
}

const toLink = (row: Row): ChannelLink => ({
  channel: row.channel,
  externalId: row.external_id,
  userId: row.user_id,
  chatId: row.chat_id,
  threadId: row.thread_id,
  home: row.home === 1,
  name: row.name,
  linkedAt: row.linked_at
})

export function linkChannel(input: {
  channel: ChannelId
  externalId: string
  userId: string
  chatId: string
  name: string
}) {
  open()
    .prepare(
      `insert into channel_links(channel, external_id, user_id, chat_id, thread_id, home, name, linked_at)
       values (?, ?, ?, ?, null, 0, ?, ?)
       on conflict(channel, external_id) do update set user_id = excluded.user_id, chat_id = excluded.chat_id,
         thread_id = null, home = 0, name = excluded.name, linked_at = excluded.linked_at`
    )
    .run(
      input.channel,
      input.externalId,
      input.userId,
      input.chatId,
      input.name,
      new Date().toISOString()
    )
}

export function channelLinkOf(
  channel: ChannelId,
  externalId: string
): ChannelLink | null {
  const row = open()
    .prepare(
      "select * from channel_links where channel = ? and external_id = ?"
    )
    .get(channel, externalId) as Row | undefined
  return row ? toLink(row) : null
}

/** Las cuentas unidas de una persona (de un canal o de todos). */
export function channelLinksOf(
  userId: string,
  channel?: ChannelId
): ChannelLink[] {
  const rows = channel
    ? open()
        .prepare(
          "select * from channel_links where user_id = ? and channel = ? order by linked_at"
        )
        .all(userId, channel)
    : open()
        .prepare(
          "select * from channel_links where user_id = ? order by linked_at"
        )
        .all(userId)
  return (rows as Row[]).map(toLink)
}

export function setChannelThread(
  channel: ChannelId,
  externalId: string,
  threadId: string | null
) {
  open()
    .prepare(
      "update channel_links set thread_id = ? where channel = ? and external_id = ?"
    )
    .run(threadId, channel, externalId)
}

/** Aquí recibe esa persona lo programado y los webhooks (un solo chat de todos sus canales). */
export function setChannelHome(channel: ChannelId, externalId: string) {
  const current = channelLinkOf(channel, externalId)
  if (!current) return
  open()
    .prepare("update channel_links set home = 0 where user_id = ?")
    .run(current.userId)
  open()
    .prepare(
      "update channel_links set home = 1 where channel = ? and external_id = ?"
    )
    .run(channel, externalId)
}

export function homeOf(userId: string): ChannelLink | null {
  return channelLinksOf(userId).find((item) => item.home) ?? null
}

export function unlinkChannel(channel: ChannelId, externalId: string) {
  open()
    .prepare("delete from channel_links where channel = ? and external_id = ?")
    .run(channel, externalId)
}

/** Desune a la persona de un canal (o de todos). */
export function unlinkUser(userId: string, channel?: ChannelId) {
  if (channel) {
    open()
      .prepare("delete from channel_links where user_id = ? and channel = ?")
      .run(userId, channel)
  } else {
    open().prepare("delete from channel_links where user_id = ?").run(userId)
  }
}

// --- Telegram (la forma de antes) ------------------------------------------------

const toTelegram = (item: ChannelLink): TelegramLink => ({
  telegramId: Number(item.externalId),
  userId: item.userId,
  chatId: Number(item.chatId),
  threadId: item.threadId,
  home: item.home,
  name: item.name,
  linkedAt: item.linkedAt
})

export function consumePairing(
  telegramId: number,
  rawCode: string,
  now = Date.now()
): PairResult {
  return consumeCode("telegram", String(telegramId), rawCode, now)
}

export function isBlocked(telegramId: number, now = Date.now()): boolean {
  return isChannelBlocked("telegram", String(telegramId), now)
}

export function link(input: {
  telegramId: number
  userId: string
  chatId: number
  name: string
}) {
  linkChannel({
    channel: "telegram",
    externalId: String(input.telegramId),
    userId: input.userId,
    chatId: String(input.chatId),
    name: input.name
  })
}

export function linkOf(telegramId: number): TelegramLink | null {
  const found = channelLinkOf("telegram", String(telegramId))
  return found ? toTelegram(found) : null
}

/** Los Telegram unidos de una persona. */
export function linksOf(userId: string): TelegramLink[] {
  return channelLinksOf(userId, "telegram").map(toTelegram)
}

export function setThread(telegramId: number, threadId: string | null) {
  setChannelThread("telegram", String(telegramId), threadId)
}

export function setHome(telegramId: number) {
  setChannelHome("telegram", String(telegramId))
}

export function unlink(telegramId: number) {
  unlinkChannel("telegram", String(telegramId))
}

// --- Bandejas entre `serve` y `gateway` ------------------------------------------

/** `serve` deja aquí lo que llegó por webhook para un canal (ya verificado). */
export function pushInbox(channel: ChannelId, payload: unknown) {
  open()
    .prepare("insert into inbox(channel, payload, created_at) values (?, ?, ?)")
    .run(channel, JSON.stringify(payload), Date.now())
}

/** El gateway saca lo pendiente de su canal (y lo borra). */
export function takeInbox(channel: ChannelId, max = 50): unknown[] {
  const base = open()
  base.exec("begin immediate")
  try {
    const rows = base
      .prepare(
        "select id, payload from inbox where channel = ? order by id limit ?"
      )
      .all(channel, max) as { id: number; payload: string }[]
    for (const row of rows) {
      base.prepare("delete from inbox where id = ?").run(row.id)
    }
    base.exec("commit")
    return rows.map((row) => JSON.parse(row.payload) as unknown)
  } catch (error) {
    base.exec("rollback")
    throw error
  }
}

/** Algo para el canal «home» de una persona (lo entrega el gateway). */
export function pushOutbox(userId: string, text: string, now = Date.now()) {
  const base = open()
  base
    .prepare("delete from outbox where created_at < ?")
    .run(now - OUTBOX_TTL_MS)
  base
    .prepare("insert into outbox(user_id, text, created_at) values (?, ?, ?)")
    .run(userId, text, now)
}

export interface OutboxItem {
  id: number
  userId: string
  text: string
  createdAt: number
}

export function pendingOutbox(max = 50): OutboxItem[] {
  const base = open()
  base
    .prepare("delete from outbox where created_at < ?")
    .run(Date.now() - OUTBOX_TTL_MS)
  return (
    base
      .prepare(
        "select id, user_id, text, created_at from outbox order by id limit ?"
      )
      .all(max) as {
      id: number
      user_id: string
      text: string
      created_at: number
    }[]
  ).map((row) => ({
    id: Number(row.id),
    userId: row.user_id,
    text: row.text,
    createdAt: Number(row.created_at)
  }))
}

export function deleteOutbox(id: number) {
  open().prepare("delete from outbox where id = ?").run(id)
}
