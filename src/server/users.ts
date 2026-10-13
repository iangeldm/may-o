import { createHash, randomBytes, randomUUID } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { mayoHome } from "../config"

/*
 * Las personas de un `mayo serve`. Cada una tiene un token (se muestra una
 * vez; aquí solo su hash), su carpeta de archivos, sus datos (conversaciones,
 * memoria, skills) y sus claves cifradas, todo separado:
 *
 *   <home>/server/users.json
 *   <home>/server/users/<id>/files/     lo único que su agente puede tocar
 *   <home>/server/users/<id>/data/      SQLite del motor, memoria, spill
 *   <home>/server/users/<id>/keys.json  claves de proveedores (vault.ts)
 *
 * La dueña (`admin`) no tiene jaula: es quien administra el equipo.
 */

export type Role = "admin" | "user"

export interface ServerUser {
  id: string
  name: string
  role: Role
  tokenHash: string
  createdAt: string
}

export const serverDir = () => path.join(mayoHome(), "server")
const usersFile = () => path.join(serverDir(), "users.json")
export const userRoot = (id: string) => path.join(serverDir(), "users", id)
export const userFiles = (id: string) => path.join(userRoot(id), "files")
export const userData = (id: string) => path.join(userRoot(id), "data")

const hash = (token: string) => createHash("sha256").update(token).digest("hex")

export function listUsers(): ServerUser[] {
  try {
    return existsSync(usersFile())
      ? (JSON.parse(readFileSync(usersFile(), "utf8")) as ServerUser[])
      : []
  } catch {
    return []
  }
}

function saveUsers(users: ServerUser[]) {
  mkdirSync(serverDir(), { recursive: true })
  writeFileSync(usersFile(), `${JSON.stringify(users, null, 2)}\n`, {
    mode: 0o600
  })
}

const NAME = /^[a-z0-9][a-z0-9._-]{0,39}$/i

/** Crea una persona y devuelve su token (no se puede volver a ver). */
export function addUser(name: string, role: Role = "user") {
  const users = listUsers()
  if (!NAME.test(name)) {
    throw new Error("El nombre: letras, números, punto, guion; hasta 40.")
  }
  if (users.some((user) => user.name.toLowerCase() === name.toLowerCase())) {
    throw new Error(`Ya existe «${name}».`)
  }
  const token = newToken()
  const user: ServerUser = {
    id: randomUUID(),
    name,
    role,
    tokenHash: hash(token),
    createdAt: new Date().toISOString()
  }
  mkdirSync(userFiles(user.id), { recursive: true })
  mkdirSync(userData(user.id), { recursive: true })
  saveUsers([...users, user])
  return { user, token }
}

/** Un token nuevo para esa persona (el anterior deja de servir). */
export function rotateToken(name: string) {
  const users = listUsers()
  const user = find(users, name)
  const token = newToken()
  user.tokenHash = hash(token)
  saveUsers(users)
  return { user, token }
}

/** Quita a la persona del servidor (sus archivos quedan en disco). */
export function removeUser(name: string) {
  const users = listUsers()
  const user = find(users, name)
  saveUsers(users.filter((item) => item.id !== user.id))
  return user
}

/** La persona de un token, o `null`. */
export function userByToken(token: string): ServerUser | null {
  if (!token.startsWith("mayo_")) return null
  const wanted = hash(token)
  return listUsers().find((user) => user.tokenHash === wanted) ?? null
}

function find(users: ServerUser[], name: string) {
  const user = users.find(
    (item) => item.name.toLowerCase() === name.toLowerCase()
  )
  if (!user) throw new Error(`No existe «${name}».`)
  return user
}

function newToken() {
  return `mayo_${randomBytes(32).toString("base64url")}`
}
