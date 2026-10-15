import {
  type ElectronApplication,
  type Page,
  test as base,
  _electron as electron
} from "@playwright/test"
import { type ChildProcess, spawn } from "node:child_process"
import {
  createWriteStream,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync
} from "node:fs"
import os from "node:os"
import path from "node:path"
import { FAKE_MODEL, type FakeModel, startFakeModel } from "./fake-model"

/*
 * Lo que comparten las pruebas e2e: May-O de verdad (Electron + el servidor
 * de Next compilado con `node scripts/build-e2e.mjs`) con una carpeta de datos
 * propia, una sesión de mentira y el modelo local falso. May-O Server no
 * existe en esa compilación: la app corre en modo sin conexión.
 */

const ORIGIN = "http://127.0.0.1:47831"
const ROOT = path.resolve(__dirname, "..")
export const USER_ID = "e2e00000-0000-4000-8000-000000000001"

interface Fixtures {
  model: FakeModel
  /** La carpeta donde trabaja el agente (la de «Mayo · voz»). */
  workspace: string
  app: ElectronApplication
  page: Page
}

export const test = base.extend<Fixtures, { userData: string; server: void }>({
  userData: [
    async ({}, use) => {
      const dir = mkdtempSync(path.join(os.tmpdir(), "mayo-e2e-"))
      await use(dir)
      rmSync(dir, { recursive: true, force: true })
    },
    { scope: "worker" }
  ],
  server: [
    async ({ userData }, use) => {
      const child = startServer(userData)
      await waitFor(ORIGIN, 60_000)
      await use()
      child.kill()
    },
    { scope: "worker", auto: true }
  ],
  model: async ({}, use) => {
    const model = await startFakeModel()
    await use(model)
    await model.close()
  },
  workspace: async ({ userData }, use) => {
    const dir = path.join(userData, `carpeta-${Date.now()}`)
    mkdirSync(dir, { recursive: true })
    seed(userData, dir)
    await use(dir)
  },
  app: async ({ userData, workspace, model }, use) => {
    void workspace
    void model
    const app = await electron.launch({
      args: [ROOT],
      cwd: ROOT,
      env: { ...process.env, MAYO_E2E_USER_DATA: userData } as Record<
        string,
        string
      >
    })
    await app.evaluate(
      async ({ session }, { origin, token }) => {
        const far = Math.floor(Date.now() / 1000) + 3600 * 24 * 365
        for (const [name, value] of [
          ["mayo-access", token],
          ["mayo-refresh", "e2e-refresh"],
          ["mayo-expires", String(far)]
        ]) {
          await session.defaultSession.cookies.set({ url: origin, name, value })
        }
      },
      { origin: ORIGIN, token: fakeJwt(USER_ID) }
    )
    await use(app)
    await app.close()
  },
  page: async ({ app }, use) => {
    const page = await app.firstWindow()
    await use(page)
  }
})

export { expect } from "@playwright/test"

/** Abre una ruta de la app en la ventana principal. */
export async function open(page: Page, route: string) {
  await page.goto(`${ORIGIN}${route}`)
}

function startServer(userData: string): ChildProcess {
  const dir = path.join(ROOT, ".next", "standalone")
  // El registro del servidor queda junto a los resultados (para ver un fallo).
  const logDir = path.join(ROOT, "test-results", "e2e")
  mkdirSync(logDir, { recursive: true })
  const log = createWriteStream(path.join(logDir, "server.log"))
  const child = spawn(process.execPath, [path.join(dir, "server.js")], {
    cwd: dir,
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      MAYO_USER_DATA: userData,
      MAYO_WORKTREES: path.join(userData, "worktrees"),
      NODE_ENV: "production",
      HOSTNAME: "127.0.0.1",
      PORT: "47831"
    }
  })
  child.stdout?.pipe(log)
  child.stderr?.pipe(log)
  return child
}

/** El perfil guardado (el de sin conexión) y los ajustes del equipo. */
function seed(userData: string, workspace: string) {
  const work = path.join(userData, "work", USER_ID)
  mkdirSync(work, { recursive: true })
  writeFileSync(
    path.join(work, "profile.json"),
    JSON.stringify({
      id: USER_ID,
      email: "e2e@mayo.test",
      fullName: "Prueba E2E",
      username: "e2e",
      nickname: "Prueba",
      occupation: "",
      about: "",
      systemPrompt: "",
      memory: "",
      memoryEnabled: false,
      memoryUpdatedAt: null,
      defaultModel: `lmstudio:${FAKE_MODEL}`,
      defaultEffort: "medium",
      showPaidModels: false,
      hiddenModels: [],
      hideModelsInBattle: false,
      isAdmin: false,
      providers: []
    })
  )
  writeFileSync(
    path.join(userData, "desktop.json"),
    JSON.stringify({
      version: 2,
      trayHint: true,
      assistantWorkspace: workspace,
      workPermission: "manual",
      jobs: false,
      closeToTray: false
    })
  )
}

/** Un JWT sin firma: el servidor local solo lee `sub` (lo valida May-O Server). */
function fakeJwt(sub: string) {
  const encode = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString("base64url")
  return `${encode({ alg: "none", typ: "JWT" })}.${encode({ sub, email: "e2e@mayo.test" })}.e2e`
}

async function waitFor(url: string, timeoutMs: number) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { method: "HEAD" })
      if (response.status < 500) return
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 300))
  }
  throw new Error(`El servidor de Next no arrancó en ${url}.`)
}
