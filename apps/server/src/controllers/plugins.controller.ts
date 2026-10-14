import type { Request, Response } from "express"
import { SITE } from "@/config/site"
import { SAVE_ERROR } from "@/libs/errors/http-error"
import { usesKey } from "@/libs/mcp/types"
import {
  type Manifest,
  manifestSchema,
  parseManifest
} from "@/libs/plugins/manifest"
import { toPluginDetail, toPluginSummary } from "@/libs/plugins/to-plugin"
import { McpConnectionModel } from "@/models/mcp-connection.model"
import { PluginModel } from "@/models/plugin.model"
import { ProfileModel } from "@/models/profile.model"
import { SkillModel } from "@/models/skill.model"
import type { RequestAuth } from "@/types/auth"
import type { Json } from "@/types/database.types"
import { checkConnection } from "@/utils/connections"
import { getAuth } from "@/utils/http"

// Palabras que ya son páginas de Extensiones.
const RESERVED_SLUGS = ["new", "review", "publish"]
// Postgres responde así cuando el slug ya existe.
const DUPLICATE = "23505"

/*
 * /api/plugins: las extensiones. El marketplace, instalar y desinstalar, el
 * editor del autor y la revisión de los admins.
 */
export class PluginsController {
  /** GET /api/plugins — publicadas y propias (todas si es admin), marcando las instaladas. */
  static async list(req: Request, res: Response) {
    const auth = getAuth(req)
    const [rows, installed] = await Promise.all([
      PluginModel.list(auth),
      PluginModel.installedVersions(auth)
    ])
    res.json(
      rows.map((row) =>
        toPluginSummary(row, auth.user.id, installed.get(row.id) ?? null)
      )
    )
  }

  /** GET /api/plugins/:slug — `null` si no existe o no se puede ver. */
  static async show(req: Request, res: Response) {
    const auth = getAuth(req)
    const row = await PluginModel.findBySlug(auth, req.params.slug as string)
    if (!row) return res.json(null)
    const version = await PluginModel.installedVersion(auth, row.id)
    res.json(toPluginDetail(row, auth.user.id, version))
  }

  /** GET /api/plugins/review — las que esperan revisión (para admins). */
  static async reviewQueue(req: Request, res: Response) {
    const auth = getAuth(req)
    const rows = await PluginModel.listPending(auth)
    res.json(rows.map((row) => toPluginDetail(row, auth.user.id, null)))
  }

  /** POST /api/plugins/:id/install — `{ secrets }`: la clave de cada servidor MCP. */
  static async install(req: Request, res: Response) {
    const auth = getAuth(req)
    const pluginId = req.params.id as string
    const secrets: Record<string, string> = req.body.secrets

    const plugin = await PluginModel.findPublished(auth, pluginId)
    if (!plugin) return res.json({ error: "Esa extensión no está publicada." })

    // Se valida otra vez: la fila pudo cambiar sin pasar por el editor.
    const parsed = manifestSchema.safeParse(plugin.manifest)
    if (!parsed.success) {
      return res.json({
        error: "Esta extensión tiene un manifiesto no válido."
      })
    }
    const missing = parsed.data.mcp.find(
      (server) => usesKey(server.auth) && !secrets[server.name]?.trim()
    )
    if (missing)
      return res.json({ error: `Falta la clave de ${missing.name}.` })

    await removeInstalled(auth, pluginId)
    const warnings = await installManifest(auth, pluginId, parsed.data, secrets)
    if (!warnings) {
      return res.json({
        error: "No pudimos instalar la extensión. Intenta de nuevo."
      })
    }
    if (warnings.length > 0) {
      return res.json({ warning: `Instalado. ${warnings.join(" ")}` })
    }
    res.json({ message: `“${plugin.name}” quedó instalada.` })
  }

  /** DELETE /api/plugins/:id/install — borra sus skills y conexiones de la cuenta. */
  static async uninstall(req: Request, res: Response) {
    const removed = await removeInstalled(getAuth(req), req.params.id as string)
    res.json(
      removed ? { message: "Extensión desinstalada." } : { error: SAVE_ERROR }
    )
  }

  /**
   * POST /api/plugins — `{ id, text, secrets }`: guarda una propia como
   * privada y la reinstala en la cuenta del autor (una clave vacía conserva
   * la guardada).
   */
  static async save(req: Request, res: Response) {
    const auth = getAuth(req)
    const pluginId: string | null = req.body.id ?? null
    const { text } = req.body
    const secrets: Record<string, string> = req.body.secrets

    // 1. Leer y validar el manifiesto.
    if (text.length > SITE.limits.plugins.manifestChars) {
      return res.json({ error: "El manifiesto es demasiado largo." })
    }
    const parsed = parseManifest(text)
    if ("errors" in parsed) {
      return res.json({ error: `Revisa la extensión: ${parsed.errors[0]}` })
    }
    const { manifest } = parsed
    if (RESERVED_SLUGS.includes(manifest.slug)) {
      return res.json({
        error: `“${manifest.slug}” está reservado; usa otro slug.`
      })
    }

    // 2. Al editar, la extensión tiene que ser suya.
    if (pluginId && !(await PluginModel.isMine(auth, pluginId))) {
      return res.json({ error: "Esa extensión no es tuya o ya no existe." })
    }

    // 3. Guardarla como borrador. El autor firma "@usuario" o con su nombre.
    const profile = await ProfileModel.find(auth)
    const saved = await PluginModel.save(auth, pluginId, {
      slug: manifest.slug,
      name: manifest.name,
      description: manifest.description,
      category: manifest.category,
      icon: manifest.icon,
      version: manifest.version,
      manifest: manifest as unknown as Json,
      author_name: profile?.username
        ? `@${profile.username}`
        : (profile?.full_name ?? ""),
      status: "draft",
      review_note: null,
      updated_at: new Date().toISOString()
    })
    if ("error" in saved) {
      return res.json({
        error:
          saved.error === DUPLICATE
            ? `El slug “${manifest.slug}” ya es de otra extensión.`
            : SAVE_ERROR
      })
    }

    // 4. Reinstalarla para que funcione ya, con las claves que no cambió.
    const keys = await McpConnectionModel.secretsForPlugin(auth, saved.id)
    for (const [name, secret] of Object.entries(secrets)) {
      if (secret.trim()) keys[name] = secret.trim()
    }
    await removeInstalled(auth, saved.id)
    const warnings = (await installManifest(
      auth,
      saved.id,
      manifest,
      keys
    )) ?? ["Se guardó, pero no pudimos activarlo en tu cuenta."]

    if (warnings.length > 0) {
      return res.json({
        warning: `Guardado. ${warnings.join(" ")}`,
        slug: manifest.slug
      })
    }
    res.json({
      message: "Guardado. Ya funciona en tu cuenta.",
      slug: manifest.slug
    })
  }

  /** POST /api/plugins/:id/submit — una propia (privada o rechazada) a revisión. */
  static async submit(req: Request, res: Response) {
    const changed = await PluginModel.submit(
      getAuth(req),
      req.params.id as string
    )
    if (changed === null) return res.json({ error: SAVE_ERROR })
    if (changed === 0) {
      return res.json({
        error: "Esa extensión ya está en revisión o publicada."
      })
    }
    res.json({
      message: "Enviado a revisión. Te avisamos aquí cuando se publique."
    })
  }

  /** DELETE /api/plugins/:id — retira una propia (quienes la instalaron la pierden). */
  static async delete(req: Request, res: Response) {
    const deleted = await PluginModel.delete(
      getAuth(req),
      req.params.id as string
    )
    res.json(deleted ? {} : { error: "No pudimos eliminar la extensión." })
  }

  /**
   * POST /api/plugins/:id/review — solo admins. Decide sobre la versión que
   * vio (`reviewedAt`): si el autor la cambió, se revisa de nuevo.
   */
  static async review(req: Request, res: Response) {
    const auth = getAuth(req)
    const { reviewedAt, decision } = req.body
    const note = req.body.note
      .trim()
      .slice(0, SITE.limits.plugins.reviewNoteLength)
    if (decision === "rejected" && !note) {
      return res.json({
        error: "Escribe por qué lo rechazas; el autor lo verá."
      })
    }

    const profile = await ProfileModel.find(auth)
    if (profile?.role !== "admin") {
      return res.json({ error: "Solo un administrador puede revisar." })
    }

    const changed = await PluginModel.review(
      auth,
      req.params.id as string,
      reviewedAt,
      decision,
      note || null
    )
    if (changed === null) return res.json({ error: SAVE_ERROR })
    if (changed === 0) {
      return res.json({
        error:
          "La extensión cambió o ya no está en revisión. Recarga la página y revísala de nuevo."
      })
    }
    res.json({
      message:
        decision === "published"
          ? "Extensión publicada."
          : "Extensión rechazada."
    })
  }
}

/**
 * Copia skills y conexiones con `plugin_id` (desinstalar las borra). Devuelve
 * los avisos (comandos repetidos, servidores caídos), o `null` si falló: en
 * ese caso deshace todo.
 */
async function installManifest(
  auth: RequestAuth,
  pluginId: string,
  manifest: Manifest,
  secrets: Record<string, string>
): Promise<string[] | null> {
  const warnings: string[] = []
  const usedCommands = await SkillModel.usedCommands(auth)

  const skills = manifest.skills.map((skill) => {
    const clash = skill.command && usedCommands.has(skill.command)
    if (clash) {
      warnings.push(
        `Ya usabas /${skill.command}: “${skill.name}” quedó sin comando.`
      )
    }
    return {
      name: skill.name,
      description: skill.description,
      instructions: skill.instructions,
      command: clash ? null : (skill.command ?? null),
      plugin_id: pluginId,
      files: skill.files
    }
  })

  const connections = manifest.mcp.map((server) => ({
    name: server.name,
    url: server.url,
    auth_type: server.auth,
    header_name: server.auth === "header" ? (server.headerName ?? null) : null,
    secret: secrets[server.name]?.trim() ?? "",
    plugin_id: pluginId
  }))

  try {
    await SkillModel.insertForPlugin(auth, skills)
    const ids = await McpConnectionModel.insertMany(auth, connections)
    await PluginModel.markInstalled(auth, pluginId, manifest.version)

    // Con OAuth no se puede probar todavía: falta que la persona inicie sesión.
    await Promise.all(
      ids.map(async (id, index) => {
        const { name, auth_type } = connections[index]
        if (auth_type === "oauth") {
          warnings.push(
            `Para usar ${name}, conéctalo en Extensiones → Mías → Conectores (inicias sesión).`
          )
          return
        }
        const check = await checkConnection(auth, id)
        if ("error" in check)
          warnings.push(`${name} no respondió: ${check.error}`)
      })
    )
  } catch {
    await removeInstalled(auth, pluginId)
    return null
  }
  return warnings
}

/** Borra las skills, las conexiones y el registro. `false` si algo falló. */
async function removeInstalled(
  auth: RequestAuth,
  pluginId: string
): Promise<boolean> {
  const parts = await Promise.all([
    SkillModel.deleteForPlugin(auth, pluginId),
    McpConnectionModel.deleteForPlugin(auth, pluginId)
  ])
  if (parts.includes(false)) return false
  return PluginModel.unmarkInstalled(auth, pluginId)
}
