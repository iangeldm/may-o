import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { workTools } from "../work-tools"
import type { ShellBackend } from "./backend"
import { dockerShell, dockerStatus } from "./docker"

/*
 * El backend de comandos aislados. Lo de Docker de verdad solo corre con
 * `MAYO_TEST_DOCKER=1` (baja una imagen y tarda): `MAYO_TEST_DOCKER=1 pnpm
 * test docker`.
 */

const root = mkdtempSync(path.join(os.tmpdir(), "mayo-sbx-"))
afterAll(() => rmSync(root, { recursive: true, force: true }))

const call = (
  tools: ReturnType<typeof workTools>,
  name: string,
  input: object
) =>
  (tools[name].execute as (input: object, options: object) => Promise<unknown>)(
    input,
    { toolCallId: "t1", messages: [] }
  )

describe("sh_* con otro backend", () => {
  it("van al backend de la cara, con /workspace como su carpeta", async () => {
    const calls: { command: string; cwd: string }[] = []
    const fake: ShellBackend = {
      kind: "docker",
      dialect: "posix",
      name: () => "bash de prueba",
      hostPath: (raw) =>
        raw.startsWith("/workspace")
          ? path.join(root, ...raw.slice(10).split("/"))
          : null,
      run: async (command, cwd) => {
        calls.push({ command, cwd })
        return {
          command,
          cwd,
          exitCode: 0,
          output: "ok",
          timedOut: false,
          truncated: false,
          ms: 1
        }
      },
      start: async (command, cwd) => ({ id: "bg1", command, cwd }),
      read: async (id) => ({
        id,
        command: "x",
        running: false,
        exitCode: 0,
        output: "",
        truncated: false
      }),
      stop: async (id) => ({ id, stopped: true }),
      list: () => [],
      dispose: async () => {}
    }
    const tools = workTools({
      workspace: root,
      jail: { root },
      mode: "auto",
      allowed: new Set(),
      shell: fake
    })
    expect(tools.sh_run.description).toContain("bash de prueba")
    await call(tools, "sh_run", { command: "ls", cwd: "/workspace/sub" })
    await call(tools, "sh_run", { command: "ls" })
    expect(calls).toEqual([
      { command: "ls", cwd: path.join(root, "sub") },
      { command: "ls", cwd: root }
    ])
    // Fuera de la jaula, ni con la ruta del contenedor.
    await expect(
      call(tools, "sh_run", { command: "ls", cwd: "/workspace/../.." })
    ).rejects.toThrow()
    expect(await call(tools, "sh_start", { command: "npm run dev" })).toEqual({
      id: "bg1",
      command: "npm run dev",
      cwd: root
    })
  })
})

describe("dockerShell", () => {
  it("traduce /workspace y no corre fuera de la carpeta", async () => {
    const shell = dockerShell({ root, key: "ana", program: "no-existe-docker" })
    expect(shell.kind).toBe("docker")
    expect(shell.dialect).toBe("posix")
    expect(shell.hostPath?.("/workspace/a/b.txt")).toBe(
      path.join(root, "a", "b.txt")
    )
    expect(shell.hostPath?.("/etc/passwd")).toBeNull()
    await expect(shell.run("ls", os.tmpdir())).rejects.toThrow(/workspace/)
  })

  it("rechaza una red con caracteres raros", () => {
    expect(() =>
      dockerShell({ root, key: "ana", network: "host --privileged" })
    ).toThrow(/Red/)
  })

  it("sin Docker, lo dice", async () => {
    const status = await dockerStatus("no-existe-docker")
    expect(status).toEqual({
      ok: false,
      error: "No encontré `no-existe-docker` en este equipo."
    })
  })
})

describe.runIf(process.env.MAYO_TEST_DOCKER === "1")("Docker de verdad", () => {
  const shell = dockerShell({
    root,
    key: `test-${process.pid}`,
    idleMs: 60_000
  })
  afterAll(() => shell.dispose(), 30_000)

  it("corre en el contenedor y escribe en la carpeta", async () => {
    const result = await shell.run(
      "id -u; pwd; echo hola > desde-docker.txt",
      root
    )
    expect(result.exitCode).toBe(0)
    const [uid, cwd] = result.output.trim().split("\n")
    expect(uid).not.toBe("0")
    expect(cwd).toBe("/workspace")
    expect(readFileSync(path.join(root, "desde-docker.txt"), "utf8")).toBe(
      "hola\n"
    )
  }, 300_000)

  it("no ve nada fuera de /workspace, ni escribe en la raíz", async () => {
    const outside = path.join(os.homedir(), ".gitconfig").replace(/\\/g, "/")
    const result = await shell.run(
      `ls /workspace/..; test -e "${outside}" && echo VISTO; touch /x 2>&1 || echo SOLO-LECTURA`,
      root
    )
    expect(result.output).not.toContain("VISTO")
    expect(result.output).toContain("SOLO-LECTURA")
  }, 60_000)

  it("sin red", async () => {
    const result = await shell.run(
      `node -e "fetch('http://1.1.1.1').then(() => console.log('CON-RED'), () => console.log('SIN-RED'))"`,
      root
    )
    expect(result.output).toContain("SIN-RED")
  }, 60_000)

  it("se mata al pasar el tiempo (con lo que arrancó)", async () => {
    const result = await shell.run("sleep 100 & sleep 200", root, 2000)
    expect(result.timedOut).toBe(true)
    expect(result.ms).toBeLessThan(10_000)
    const left = await shell.run(
      "for p in /proc/[0-9]*; do tr '\\0' ' ' < $p/cmdline 2>/dev/null; echo; done | grep -c '^sleep [12]00' || true",
      root
    )
    expect(left.output.trim()).toBe("0")
  }, 60_000)

  it("sh_start / sh_stop en segundo plano", async () => {
    const { id } = await shell.start(
      "while true; do echo vivo; sleep 1; done",
      root
    )
    const first = await shell.read(id, 1500)
    expect(first.running).toBe(true)
    expect(first.output).toContain("vivo")
    await shell.stop(id)
    const after = await shell.read(id, 2000)
    expect(after.running).toBe(false)
  }, 60_000)
})
