import type { Request, Response } from "express"
import { LOCAL_MODELS_ENABLED, SITE } from "@/config/site"
import { ToolError } from "@/libs/ai/friendly-error"
import { HttpError, SAVE_ERROR } from "@/libs/errors/http-error"
import { plural } from "@/libs/format"
import {
  APP_RETURN_HEADER,
  appReturnOfState,
  safeAppReturn
} from "@/libs/mcp/app-return"
import { finishOAuth } from "@/libs/mcp/oauth"
import { availableConnectors } from "@/libs/mcp/oauth-clients"
import { type ConnectionAuth, HEADER_NAME, usesKey } from "@/libs/mcp/types"
import { checkUrl } from "@/libs/net/url-guard"
import { runMcpTool } from "@/libs/tools/mcp-tools"
import { APPROVAL_MODES } from "@/libs/tools/tool-names"
import { McpConnectionModel } from "@/models/mcp-connection.model"
import { ToolPermissionModel } from "@/models/tool-permission.model"
import {
  checkConnection,
  openUserConnection,
  startConnectionOAuth
} from "@/utils/connections"
import { getAuth } from "@/utils/http"

const { perUser, nameLength } = SITE.limits.connections
const AUTH_TYPES: ConnectionAuth[] = ["none", "bearer", "header", "oauth"]
const LOGIN_FAILED = `no dejó iniciar sesión desde ${SITE.brand.name}. Intenta más tarde.`

/*
 * Conectores MCP: el catálogo, las conexiones de quien llama (crear, probar,
 * iniciar sesión, apagar, borrar), los permisos "siempre" y las herramientas
 * que usa Work desde el escritorio. `x-app-return` dice adónde vuelve el
 * cliente después de iniciar sesión en un servicio.
 */
export class ConnectionsController {
  /** GET /api/connectors — el catálogo de este despliegue (depende de sus variables). */
  static connectors(_req: Request, res: Response) {
    res.json(availableConnectors())
  }

  /** GET /api/connections — sin sus claves (solo los últimos 4). */
  static async list(req: Request, res: Response) {
    res.json(await McpConnectionModel.list(getAuth(req)))
  }

  /**
   * POST /api/connections/catalog/:catalogId — con OAuth devuelve `redirect`
   * (la página del servicio); sin clave conecta en el acto.
   */
  static async connectCatalog(req: Request, res: Response) {
    const auth = getAuth(req)
    const connector = availableConnectors().find(
      (item) => item.id === req.params.catalogId
    )
    if (!connector)
      return res.json({ error: "Ese conector no está disponible." })
    if (connector.auth === "bearer") {
      return res.json({ error: `${connector.name} se conecta con una clave.` })
    }

    // 1. La conexión: la que ya existe para ese conector o una nueva.
    let id = await McpConnectionModel.findByCatalog(auth, connector.id)
    if (!id) {
      if ((await McpConnectionModel.count(auth)) >= perUser) {
        return res.json({ error: `Puedes tener hasta ${perUser} conexiones.` })
      }
      id = await McpConnectionModel.insert(auth, {
        name: connector.name,
        url: connector.url,
        auth_type: connector.auth,
        catalog_id: connector.id,
        secret: ""
      })
      if (!id) return res.json({ error: SAVE_ERROR })
    }

    // 2. Con OAuth, a iniciar sesión (salvo que ya haya una sesión válida).
    if (connector.auth === "oauth") {
      try {
        const url = await startConnectionOAuth(
          auth,
          { id, url: connector.url, catalogId: connector.id },
          appReturnOf(req)
        )
        if (url) return res.json({ redirect: url.toString() })
      } catch {
        return res.json({ error: `${connector.name} ${LOGIN_FAILED}` })
      }
    }

    // 3. Ya conectado: traer sus herramientas.
    const check = await checkConnection(auth, id)
    if ("error" in check) {
      return res.json({ warning: `${connector.name}: ${check.error}` })
    }
    res.json({ message: `${connector.name} quedó conectado.` })
  }

  /** POST /api/connections/:id/reconnect — vuelve a iniciar sesión (`redirect`). */
  static async reconnect(req: Request, res: Response) {
    const auth = getAuth(req)
    const target = await McpConnectionModel.findTarget(
      auth,
      req.params.id as string
    )
    if (!target || target.authType !== "oauth") {
      return res.json({ error: "Esa conexión no usa inicio de sesión." })
    }

    try {
      const url = await startConnectionOAuth(auth, target, appReturnOf(req))
      if (url) return res.json({ redirect: url.toString() })
      res.json({ message: `${target.name} ya tiene una sesión activa.` })
    } catch {
      res.json({ error: `${target.name} ${LOGIN_FAILED}` })
    }
  }

  /**
   * POST /api/connections — crea (`id` null) o edita una conexión propia y la
   * prueba. Al editar, una clave vacía conserva la guardada.
   */
  static async save(req: Request, res: Response) {
    const auth = getAuth(req)
    const id: string | null = req.body.id ?? null
    const form = {
      name: req.body.name.trim(),
      url: req.body.url.trim(),
      authType: (req.body.authType.trim() || "none") as ConnectionAuth,
      headerName: req.body.headerName.trim(),
      secret: req.body.secret.trim()
    }
    const { secret, ...fields } = form

    // 1. Validar.
    let problem: string | null = null
    if (!form.name || form.name.length > nameLength) {
      problem = `Ponle un nombre de hasta ${nameLength} caracteres.`
    } else {
      problem = checkUrl(form.url, LOCAL_MODELS_ENABLED)
    }
    if (!problem && !AUTH_TYPES.includes(form.authType)) {
      problem = "Elige cómo se autentica."
    }
    if (
      !problem &&
      form.authType === "header" &&
      !HEADER_NAME.test(form.headerName)
    ) {
      problem = "Escribe el nombre del header (p. ej. X-Api-Key)."
    }
    if (!problem && usesKey(form.authType) && !id && !secret) {
      problem = "Pega la clave del servidor."
    }
    if (problem) return res.json({ error: problem, fields })

    // 2. Guardar. Sin clave nueva se conserva la guardada (salvo si ya no usa clave).
    const row = {
      name: form.name,
      url: form.url,
      auth_type: form.authType,
      header_name: form.authType === "header" ? form.headerName : null,
      ...(secret || !usesKey(form.authType) ? { secret } : {}),
      updated_at: new Date().toISOString()
    }
    let connectionId = id
    if (connectionId) {
      const saved = await McpConnectionModel.update(auth, connectionId, row)
      if (!saved) return res.json({ error: SAVE_ERROR, fields })
    } else {
      if ((await McpConnectionModel.count(auth)) >= perUser) {
        return res.json({
          error: `Puedes tener hasta ${perUser} conexiones.`,
          fields
        })
      }
      connectionId = await McpConnectionModel.insert(auth, row)
      if (!connectionId) return res.json({ error: SAVE_ERROR, fields })
    }

    // 3. Con OAuth, falta iniciar sesión en el servicio.
    if (form.authType === "oauth") {
      try {
        const url = await startConnectionOAuth(
          auth,
          { id: connectionId, url: form.url, catalogId: null },
          appReturnOf(req)
        )
        if (url) return res.json({ redirect: url.toString() })
      } catch {
        return res.json({
          warning:
            "Guardada, pero el servidor no dejó iniciar sesión. Revisa la dirección o usa una clave."
        })
      }
    }

    // 4. Probarla.
    const check = await checkConnection(auth, connectionId)
    if ("error" in check) {
      return res.json({
        warning: `Guardada, pero no respondió: ${check.error}`
      })
    }
    res.json({
      message: `Conectada: ${plural(check.count, "herramienta", "herramientas")}.`
    })
  }

  /** POST /api/connections/:id/test — vuelve a probarla y actualiza sus herramientas. */
  static async test(req: Request, res: Response) {
    const check = await checkConnection(getAuth(req), req.params.id as string)
    if ("error" in check) return res.json({ error: check.error })
    res.json({
      message: `Responde: ${plural(check.count, "herramienta", "herramientas")}.`
    })
  }

  /** PATCH /api/connections/:id/enabled — apagada, sus herramientas no se ofrecen. */
  static async toggle(req: Request, res: Response) {
    const saved = await McpConnectionModel.update(
      getAuth(req),
      req.params.id as string,
      { enabled: req.body.enabled, updated_at: new Date().toISOString() }
    )
    res.json(saved ? {} : { error: SAVE_ERROR })
  }

  /** PATCH /api/connections/:id/approval — cuándo pide permiso. */
  static async approval(req: Request, res: Response) {
    const { approval } = req.body
    if (!APPROVAL_MODES.some((mode) => mode.value === approval)) {
      return res.json({ error: "Opción no válida." })
    }
    const saved = await McpConnectionModel.update(
      getAuth(req),
      req.params.id as string,
      { approval, updated_at: new Date().toISOString() }
    )
    res.json(saved ? {} : { error: SAVE_ERROR })
  }

  /** DELETE /api/connections/:id — con su clave. */
  static async delete(req: Request, res: Response) {
    const deleted = await McpConnectionModel.delete(
      getAuth(req),
      req.params.id as string
    )
    res.json(deleted ? {} : { error: "No pudimos borrar la conexión." })
  }

  /** GET /api/connections/tools — las activas con sus herramientas, sin claves (Work). */
  static async tools(req: Request, res: Response) {
    const connections = await McpConnectionModel.listEnabled(getAuth(req))
    res.json(
      connections.map(({ id, name, approval, tools }) => ({
        id,
        name,
        approval,
        tools
      }))
    )
  }

  /** POST /api/connections/:id/call — usa una herramienta (`{ tool, input }`); 502 si falla. */
  static async call(req: Request, res: Response) {
    const auth = getAuth(req)
    const target = await McpConnectionModel.findTarget(
      auth,
      req.params.id as string
    )
    if (!target) throw HttpError.notFound("Esa conexión ya no existe.")

    try {
      const client = await openUserConnection(auth, target)
      res.json(
        await runMcpTool(client, target.name, req.body.tool, req.body.input)
      )
    } catch (error) {
      if (error instanceof ToolError) throw HttpError.badGateway(error.message)
      throw error
    }
  }

  /** GET /api/tool-permissions — las permitidas "siempre", las más nuevas arriba. */
  static async permissions(req: Request, res: Response) {
    res.json(await ToolPermissionModel.list(getAuth(req)))
  }

  /** POST /api/tool-permissions — `{ tool }`: desde ahora se usa sin pedir permiso. */
  static async allowTool(req: Request, res: Response) {
    const name = req.body.tool.trim()
    if (!name || name.length > 128) {
      return res.json({ error: "Herramienta no válida." })
    }
    const saved = await ToolPermissionModel.allow(getAuth(req), name)
    res.json(saved ? {} : { error: SAVE_ERROR })
  }

  /** DELETE /api/tool-permissions/:tool — vuelve a pedir permiso. */
  static async revokeTool(req: Request, res: Response) {
    const saved = await ToolPermissionModel.revoke(
      getAuth(req),
      req.params.tool as string
    )
    res.json(saved ? {} : { error: SAVE_ERROR })
  }

  /**
   * POST /api/mcp/oauth/finish — el cliente termina el inicio de sesión con el
   * código que le reenvió el callback: tokens y prueba. 400 si no se pudo.
   */
  static async finishOAuth(req: Request, res: Response) {
    const auth = getAuth(req)
    const { code, state } = req.body

    // El `state` dice qué conexión estaba iniciando sesión (y es de esta persona).
    const connection = await McpConnectionModel.findByOAuthState(auth, state)
    if (!connection) {
      return res
        .status(400)
        .json({ error: "La sesión caducó. Vuelve a conectar." })
    }

    try {
      await finishOAuth(
        connection,
        McpConnectionModel.oauthStore(auth),
        code,
        state
      )
    } catch {
      return res.status(400).json({
        error: `${connection.name} no aceptó el inicio de sesión. Intenta de nuevo.`
      })
    }

    const check = await checkConnection(auth, connection.id)
    if ("error" in check) {
      return res
        .status(400)
        .json({ error: `${connection.name}: ${check.error}` })
    }
    res.json({ connected: connection.name })
  }

  /**
   * GET /api/mcp/oauth/callback (pública) — la vuelta del servicio. Aquí no
   * hay sesión de nadie: solo se reenvía el código al cliente que lo empezó
   * (lo dice el `state`), y él lo termina en /finish con su token.
   */
  static callback(req: Request, res: Response) {
    const code = String(req.query.code ?? "")
    const state = String(req.query.state ?? "")
    const appReturn = state ? appReturnOfState(state) : null
    if (!appReturn) {
      return res
        .status(400)
        .type("text/plain")
        .send(
          `No sabemos a dónde volver. Conecta otra vez desde ${SITE.brand.name}.`
        )
    }

    const target = new URL(appReturn)
    if (req.query.error || !code) {
      target.searchParams.set("error", "No se completó el inicio de sesión.")
    } else {
      target.searchParams.set("code", code)
      target.searchParams.set("state", state)
    }
    res.redirect(target.toString())
  }
}

/** Adónde vuelve el cliente tras iniciar sesión en un servicio (`x-app-return`). */
function appReturnOf(req: Request) {
  return safeAppReturn(req.get(APP_RETURN_HEADER))
}
