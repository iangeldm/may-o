import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { type Server, createServer } from "node:http"
import type { AddressInfo } from "node:net"
import os from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { closeStores } from "@may-o/agent"
import { type ScriptStep, scriptedModel } from "@may-o/agent/testing"
import { closeLinks } from "../gateway/links"
import type { ResolvedModel } from "../models"
import { createApi } from "./api"
import {
  checkSandbox,
  describeSandbox,
  guestShell,
  prepareSandbox,
  sandboxState
} from "./sandbox"
import { spaceFor } from "./space"
import { addUser, userFiles } from "./users"
import { forgetMasterKey } from "./vault"

/*
 * La terminal de las invitadas (D8). Lo de Docker de verdad solo con
 * `MAYO_TEST_DOCKER=1` (baja una imagen): una invitada corre sh_run por la
 * API y el comando vive en el contenedor.
 */

const root = mkdtempSync(path.join(os.tmpdir(), "mayo-sandbox-"))
process.env.MAYO_HOME = path.join(root, "home")
forgetMasterKey()

afterAll(() => {
  closeLinks()
  closeStores()
  rmSync(root, { recursive: true, force: true })
})

describe("sandbox de invitadas", () => {
  it("sin revisar (pruebas, TUI) no hay sandbox", () => {
    expect(sandboxState().backend).toBe("off")
    expect(guestShell("x", root)).toBeNull()
  })

  it("apagado por configuración o sin Docker: lo dice", async () => {
    const off = await checkSandbox({ serve: { sandbox: { backend: "off" } } })
    expect(off.backend).toBe("off")
    const missing = await checkSandbox({
      serve: { sandbox: { program: "no-existe-docker" } }
    })
    expect(missing).toEqual({
      backend: "unavailable",
      reason: "No encontré `no-existe-docker` en este equipo."
    })
    expect(describeSandbox(missing)).toMatch(/no tienen terminal/)
  })

  it("sin Docker, la invitada sigue sin sh_*", () => {
    const { user } = addUser("carla")
    const space = spaceFor(user)
    expect(space.limits.shell).toBeUndefined()
    expect(space.limits.hiddenTools).toContain("sh_run")
  })
})

describe.runIf(process.env.MAYO_TEST_DOCKER === "1")(
  "sandbox con Docker de verdad",
  () => {
    let server: Server | undefined
    let model = scriptedModel([{ text: "hola" }])
    const useScript = (steps: ScriptStep[]) => {
      model = scriptedModel(steps)
    }
    afterAll(() => {
      server?.close()
    })

    it("una invitada corre comandos solo en su contenedor", async () => {
      addUser("duena", "admin")
      const guest = addUser("dani")
      const state = await prepareSandbox({ prune: true })
      expect(state.backend).toBe("docker")
      const space = spaceFor(guest.user)
      expect(space.limits.shell?.kind).toBe("docker")
      expect(space.limits.hiddenTools).not.toContain("sh_run")
      expect(space.limits.hiddenTools).toContain("sys_processes")

      // Un archivo de otra persona, al lado, que no debe ver.
      const other = addUser("eva")
      writeFileSync(
        path.join(userFiles(other.user.id), "secreto.txt"),
        "CONTENIDO-PRIVADO"
      )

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
      await new Promise<void>((resolve) =>
        server!.listen(0, "127.0.0.1", resolve)
      )
      const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
      const call = async (method: string, pathname: string, body?: unknown) => {
        const response = await fetch(`${base}${pathname}`, {
          method,
          headers: {
            Authorization: `Bearer ${guest.token}`,
            "Content-Type": "application/json"
          },
          body: body ? JSON.stringify(body) : undefined
        })
        return response.text()
      }
      await call("PUT", "/v1/settings", {
        model: "anthropic:claude-test",
        mode: "auto"
      })
      expect(JSON.parse(await call("GET", "/v1/me"))).toMatchObject({
        shell: true,
        shellBackend: "docker"
      })
      const thread = JSON.parse(await call("POST", "/v1/threads", {})) as {
        id: string
      }

      useScript([
        {
          tools: [
            {
              name: "sh_run",
              input: {
                command:
                  "echo DENTRO-$(id -u); pwd; echo hola > hecho.txt; ls /workspace/.. ; ls /workspace/../../ 2>&1 | head -50; cat ../*/files/secreto.txt 2>&1 || echo NO-$((2+3))VEO"
              }
            }
          ]
        },
        {
          tools: [
            {
              name: "sh_run",
              input: {
                command: `node -e "fetch('http://1.1.1.1').then(() => console.log('CON'+'-RED'), () => console.log('SIN'+'-RED'))"`
              }
            }
          ]
        },
        {
          tools: [
            {
              name: "sh_run",
              input: {
                command: "sleep 120; echo NO-$((1+1))DEBE",
                timeoutSeconds: 2
              }
            }
          ]
        },
        { text: "Listo." }
      ])
      const answer = await call("POST", `/v1/threads/${thread.id}/messages`, {
        text: "prueba la terminal"
      })
      expect(answer).toMatch(/DENTRO-[1-9]/)
      expect(answer).toContain("/workspace")
      expect(answer).toContain("NO-5VEO")
      expect(answer).not.toContain("CONTENIDO-PRIVADO")
      expect(answer).toContain("SIN-RED")
      expect(answer).toContain('"timedOut":true')
      expect(answer).not.toContain("NO-2DEBE")
      expect(
        readFileSync(path.join(userFiles(guest.user.id), "hecho.txt"), "utf8")
      ).toBe("hola\n")
      await space.limits.shell?.dispose()
    }, 300_000)
  }
)
