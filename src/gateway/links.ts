import { randomInt } from "node:crypto"
import { mkdirSync } from "node:fs"
import path from "node:path"
import { DatabaseSync } from "node:sqlite"
import { serverDir } from "../server/users"

/*
 * Quién de Telegram es quién en el servidor. Un solo bot por servidor; cada
 * persona pide su código (POST /v1/telegram/pair) y se lo escribe al bot
 * (`/start CODIGO` o el enlace t.me/<bot>?start=CODIGO). Como el
 * emparejamiento de Hermes (gateway/pairing.py), pero lo pide la persona y no
 * lo aprueba la dueña:
 *
 *   - 8 caracteres sin los que se confunden (0/O, 1/I/L), vence en 1 hora
 *   - como mucho 3 pendientes por persona
 *   - 5 códigos fallidos desde una cuenta de Telegram = 1 hora bloqueada
 *
 * Vive en <home>/server/gateway.db (SQLite, WAL): `mayo serve` crea los
 * códigos y `mayo gateway` los usa, aunque sean dos procesos.
 */

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
export const CODE_TTL_MS = 60 * 60 * 1000
const MAX_PENDING = 3
const MAX_FAILS = 5
const BLOCK_MS = 60 * 60 * 1000

export interface TelegramLink {
  telegramId: number
  userId: string
  chatId: number
  /** La conversación activa en ese chat. */
  threadId: string | null
  /** ¿Aquí llegan los trabajos programados? (/sethome) */
  home: boolean
  name: string
  linkedAt: string
}

const SCHEMA = `
create table if not exists meta(key text primary key, value text);
create table if not exists pairings(code text primary key, user_id text not null, expires_at integer not null);
create table if not exists links(
  telegram_id integer primary key, user_id text not null, chat_id integer not null,
  thread_id text, home integer not null default 0, name text not null, linked_at text not null);
create table if not exists fails(telegram_id integer primary key, count integer not null, until integer not null);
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
  dbFile = file
  return db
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

/** Usa un código desde una cuenta de Telegram (cuenta los fallos). */
export function consumePairing(
  telegramId: number,
  rawCode: string,
  now = Date.now()
): PairResult {
  const base = open()
  if (isBlocked(telegramId, now)) return { ok: false, reason: "blocked" }
  const code = rawCode.trim().toUpperCase()
  const row = base
    .prepare("select user_id, expires_at from pairings where code = ?")
    .get(code) as { user_id: string; expires_at: number } | undefined
  if (row && row.expires_at >= now) {
    base.prepare("delete from pairings where code = ?").run(code)
    base.prepare("delete from fails where telegram_id = ?").run(telegramId)
    return { ok: true, userId: row.user_id }
  }
  const fail = base
    .prepare("select count from fails where telegram_id = ?")
    .get(telegramId) as { count: number } | undefined
  const count = (fail?.count ?? 0) + 1
  base
    .prepare(
      "insert into fails(telegram_id, count, until) values (?, ?, ?) on conflict(telegram_id) do update set count = excluded.count, until = excluded.until"
    )
    .run(telegramId, count, count >= MAX_FAILS ? now + BLOCK_MS : 0)
  return count >= MAX_FAILS
    ? { ok: false, reason: "blocked" }
    : { ok: false, reason: "invalid", left: MAX_FAILS - count }
}

export function isBlocked(telegramId: number, now = Date.now()): boolean {
  const row = open()
    .prepare("select count, until from fails where telegram_id = ?")
    .get(telegramId) as { count: number; until: number } | undefined
  if (!row || row.count < MAX_FAILS) return false
  if (row.until > now) return true
  open().prepare("delete from fails where telegram_id = ?").run(telegramId)
  return false
}

type Row = {
  telegram_id: number
  user_id: string
  chat_id: number
  thread_id: string | null
  home: number
  name: string
  linked_at: string
}

const toLink = (row: Row): TelegramLink => ({
  telegramId: Number(row.telegram_id),
  userId: row.user_id,
  chatId: Number(row.chat_id),
  threadId: row.thread_id,
  home: row.home === 1,
  name: row.name,
  linkedAt: row.linked_at
})

export function link(input: {
  telegramId: number
  userId: string
  chatId: number
  name: string
}) {
  open()
    .prepare(
      `insert into links(telegram_id, user_id, chat_id, thread_id, home, name, linked_at)
       values (?, ?, ?, null, 0, ?, ?)
       on conflict(telegram_id) do update set user_id = excluded.user_id, chat_id = excluded.chat_id,
         thread_id = null, home = 0, name = excluded.name, linked_at = excluded.linked_at`
    )
    .run(
      input.telegramId,
      input.userId,
      input.chatId,
      input.name,
      new Date().toISOString()
    )
}

export function linkOf(telegramId: number): TelegramLink | null {
  const row = open()
    .prepare("select * from links where telegram_id = ?")
    .get(telegramId) as Row | undefined
  return row ? toLink(row) : null
}

export function linksOf(userId: string): TelegramLink[] {
  return (
    open().prepare("select * from links where user_id = ?").all(userId) as Row[]
  ).map(toLink)
}

export function setThread(telegramId: number, threadId: string | null) {
  open()
    .prepare("update links set thread_id = ? where telegram_id = ?")
    .run(threadId, telegramId)
}

/** Este chat recibe los trabajos programados de esa persona (solo uno). */
export function setHome(telegramId: number) {
  const current = linkOf(telegramId)
  if (!current) return
  open()
    .prepare("update links set home = 0 where user_id = ?")
    .run(current.userId)
  open()
    .prepare("update links set home = 1 where telegram_id = ?")
    .run(telegramId)
}

export function unlink(telegramId: number) {
  open().prepare("delete from links where telegram_id = ?").run(telegramId)
}

export function unlinkUser(userId: string) {
  open().prepare("delete from links where user_id = ?").run(userId)
}
