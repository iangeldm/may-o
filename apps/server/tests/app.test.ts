import request from "supertest"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { createApp } from "@/create-app"

/*
 * Pruebas de la tubería HTTP (middlewares, validación y errores) sin hablar
 * con Supabase ni con modelos: el cliente de Supabase se reemplaza por uno
 * falso que acepta el token "valido".
 */

const USER = { id: "11111111-1111-4111-8111-111111111111", email: "a@b.co" }

vi.mock("@/libs/supabase/client", () => ({
  createUserClient: () => ({
    auth: {
      getUser: async (token: string) =>
        token === "valido"
          ? { data: { user: USER }, error: null }
          : { data: { user: null }, error: new Error("token no válido") }
    }
  })
}))

let app: ReturnType<typeof createApp>

beforeEach(() => {
  app = createApp()
})

const withSession = { Authorization: "Bearer valido" }

describe("rutas públicas", () => {
  it("health responde sin sesión", async () => {
    const response = await request(app).get("/api/health")
    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({ ok: true, name: "May-O" })
  })

  it("una ruta fuera del API es 404 en texto", async () => {
    const response = await request(app).get("/no-existe")
    expect(response.status).toBe(404)
    expect(response.type).toBe("text/plain")
  })

  it("manda las cabeceras de seguridad y no dice que es Express", async () => {
    const response = await request(app).get("/api/health")
    expect(response.headers["x-powered-by"]).toBeUndefined()
    expect(response.headers["x-content-type-options"]).toBe("nosniff")
  })
})

describe("sesión", () => {
  it("sin token es 401", async () => {
    const response = await request(app).get("/api/profile")
    expect(response.status).toBe(401)
    expect(response.text).toBe("Inicia sesión.")
  })

  it("con un token falso es 401", async () => {
    const response = await request(app)
      .get("/api/models")
      .set("Authorization", "Bearer falso")
    expect(response.status).toBe(401)
  })
})

describe("validación", () => {
  it("un chat sin modelo es 400 con el motivo", async () => {
    const response = await request(app)
      .post("/api/chat")
      .set(withSession)
      .send({ id: "c1", message: { id: "m1", role: "user", parts: [] } })
    expect(response.status).toBe(400)
    expect(response.text).toBe("Elige un modelo.")
  })

  it("una batalla sin prompt es 400", async () => {
    const response = await request(app)
      .post("/api/battle")
      .set(withSession)
      .send({ model: "openai:gpt-5", prompt: "   " })
    expect(response.status).toBe(400)
    expect(response.text).toBe("Escribe un prompt.")
  })

  it("una voz con caracteres raros es 400", async () => {
    const response = await request(app)
      .post("/api/speech")
      .set(withSession)
      .send({ voice: "openai:../../x", text: "hola" })
    expect(response.status).toBe(400)
  })

  it("un proyecto con id que no es uuid es 400", async () => {
    const response = await request(app)
      .post("/api/projects/abc/files")
      .set(withSession)
    expect(response.status).toBe(400)
  })

  it("un JSON roto es 400 sin detalles internos", async () => {
    const response = await request(app)
      .post("/api/chat")
      .set(withSession)
      .set("Content-Type", "application/json")
      .send("{roto")
    expect(response.status).toBe(400)
    expect(response.text).toBe("El cuerpo no es un JSON válido.")
  })
})

describe("límites", () => {
  it("pasado el límite de IA por minuto responde 429", async () => {
    const send = () =>
      request(app)
        .post("/api/title")
        .set(withSession)
        .send({ chatId: "", model: "openai:gpt-5" })

    // Los primeros fallan por validación (400); al pasar el tope, 429.
    const statuses: number[] = []
    for (let index = 0; index < 32; index++) {
      statuses.push((await send()).status)
    }
    expect(statuses[0]).toBe(400)
    expect(statuses.at(-1)).toBe(429)
  })
})

describe("rutas de la cuenta", () => {
  it.each([
    ["get", "/api/chats"],
    ["get", "/api/projects"],
    ["get", "/api/plugins"],
    ["get", "/api/connections"],
    ["get", "/api/usage"],
    ["get", "/api/routines"],
    ["get", "/api/work-shares/t1"],
    ["patch", "/api/profile/name"]
  ] as const)("%s %s sin token es 401", async (method, path) => {
    const response = await request(app)[method](path)
    expect(response.status).toBe(401)
  })

  it("una conversación compartida con un enlace raro es null sin sesión", async () => {
    const response = await request(app).get("/api/shared/no-es-uuid")
    expect(response.status).toBe(200)
    expect(response.body).toBeNull()
  })

  it("la vuelta de OAuth sin state no redirige a ninguna parte", async () => {
    const response = await request(app).get("/api/mcp/oauth/callback?code=x")
    expect(response.status).toBe(400)
  })

  it("compartir una conversación de Work con partes que no se muestran es 400", async () => {
    const response = await request(app)
      .put("/api/work-shares/t1")
      .set(withSession)
      .send({
        title: "Arreglar el login",
        messages: [
          {
            id: "m1",
            role: "assistant",
            parts: [{ type: "file", url: "data:,secreto" }]
          }
        ]
      })
    expect(response.status).toBe(400)
  })

  it("compartir una conversación de Work con un id raro es 400", async () => {
    const response = await request(app)
      .delete("/api/work-shares/..%2Fotra")
      .set(withSession)
    expect(response.status).toBe(400)
  })

  it("mover una conversación a un proyecto que no es uuid es 400", async () => {
    const response = await request(app)
      .post("/api/chats/c1/move")
      .set(withSession)
      .send({ projectId: "abc" })
    expect(response.status).toBe(400)
  })
})

describe("sesión con May-O Server", () => {
  it("entrar sin datos responde el error del formulario", async () => {
    const response = await request(app).post("/api/auth/sign-in").send({})
    expect(response.status).toBe(200)
    expect(response.body.error).toBe("Escribe tu correo y tu contraseña.")
  })

  it("crear la cuenta sin aceptar los términos no llega a Supabase", async () => {
    const response = await request(app).post("/api/auth/sign-up").send({
      fullName: "Ana",
      email: "ana@ejemplo.co",
      password: "segura123"
    })
    expect(response.body.error).toContain("acepta los términos")
  })

  it("Google no abre si la vuelta no es de un cliente permitido", async () => {
    const response = await request(app).get(
      "/api/auth/google?returnTo=https://otra-pagina.com"
    )
    expect(response.status).toBe(400)
  })

  it("la vuelta de Google sin su cookie no inicia sesión", async () => {
    const response = await request(app).get("/api/auth/callback?code=x")
    expect(response.status).toBe(400)
  })

  it("el modelo desde el equipo exige sesión", async () => {
    const response = await request(app)
      .post("/api/models/stream")
      .send({ model: "openai:gpt-5", options: {} })
    expect(response.status).toBe(401)
  })
})

describe("entrar a mayo con el navegador", () => {
  it("preguntar sin el código de la terminal es 400", async () => {
    const response = await request(app)
      .post("/api/auth/device/token")
      .send({ deviceCode: "corto" })
    expect(response.status).toBe(400)
  })

  it("autorizar exige una sesión", async () => {
    const response = await request(app)
      .post("/api/auth/device/approve")
      .send({ userCode: "ABCD-EFGH", refreshToken: "r", expiresAt: 1 })
    expect(response.status).toBe(401)
  })

  it("un código mal escrito no llega a la base de datos", async () => {
    const response = await request(app)
      .post("/api/auth/device/approve")
      .set(withSession)
      .send({ userCode: "0000", refreshToken: "r", expiresAt: 1 })
    expect(response.status).toBe(200)
    expect(response.body.error).toContain("no existe o ya venció")
  })
})
