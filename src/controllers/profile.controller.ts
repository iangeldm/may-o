import type { Request, Response } from "express"
import { SITE } from "@/config/site"
import { EFFORTS } from "@/libs/ai/efforts"
import { HttpError, SAVE_ERROR } from "@/libs/errors/http-error"
import { ProfileModel } from "@/models/profile.model"
import { getAuth } from "@/utils/http"
import { getProfile } from "@/utils/profile"

const { nicknameMaxLength, occupationMaxLength, textMaxLength, memoryChars } =
  SITE.limits.personalization

/*
 * /api/profile: el perfil y sus formularios de Configuración. Cada cambio
 * responde un `ActionResult` con el mismo mensaje que la web.
 */
export class ProfileController {
  /** GET /api/profile — sin claves (solo sus últimos 4). */
  static async show(req: Request, res: Response) {
    const profile = await getProfile(getAuth(req))
    if (!profile) throw HttpError.unauthorized()
    res.json(profile)
  }

  /** PATCH /api/profile/name — se ve en el menú; la IA lo usa si no hay apodo. */
  static async name(req: Request, res: Response) {
    const fullName = req.body.fullName.trim()
    const fields = { fullName }
    if (!fullName) return res.json({ error: "Escribe tu nombre.", fields })
    if (fullName.length > SITE.limits.account.nameMaxLength) {
      return res.json({ error: "El nombre es demasiado largo.", fields })
    }

    const failed = await ProfileModel.update(getAuth(req), {
      full_name: fullName
    })
    res.json(
      failed ? { error: SAVE_ERROR, fields } : { message: "Nombre guardado." }
    )
  }

  /** PATCH /api/profile/username — se guarda sin @ y en minúsculas. */
  static async username(req: Request, res: Response) {
    const raw = req.body.username.trim()
    const fields = { username: raw }
    const { usernameMinLength: min, usernameMaxLength: max } =
      SITE.limits.account

    if (!raw.startsWith("@")) {
      return res.json({
        error: "El nombre de usuario empieza con @, p. ej. @ana_dev.",
        fields
      })
    }
    const username = raw.slice(1).toLowerCase()
    if (!new RegExp(`^[a-z0-9_]{${min},${max}}$`).test(username)) {
      return res.json({
        error: `Usa de ${min} a ${max} letras, números o _ (sin espacios ni tildes).`,
        fields
      })
    }

    const failed = await ProfileModel.update(getAuth(req), { username })
    // 23505 = otra persona ya lo usa.
    if (failed === "23505") {
      return res.json({ error: `@${username} ya está en uso.`, fields })
    }
    res.json(
      failed ? { error: SAVE_ERROR } : { message: `Ahora eres @${username}.` }
    )
  }

  /** PATCH /api/profile/preferences — sobre ti, instrucciones, modelo y esfuerzo. */
  static async preferences(req: Request, res: Response) {
    const nickname = req.body.nickname.trim()
    const occupation = req.body.occupation.trim()
    const about = req.body.about.trim()
    const systemPrompt = req.body.systemPrompt.trim()
    const { defaultModel, defaultEffort } = req.body

    if (
      nickname.length > nicknameMaxLength ||
      occupation.length > occupationMaxLength
    ) {
      return res.json({
        error: "El nombre o la ocupación son demasiado largos."
      })
    }
    if (systemPrompt.length > textMaxLength || about.length > textMaxLength) {
      return res.json({
        error: `Las instrucciones pueden tener hasta ${textMaxLength} caracteres.`
      })
    }
    if (
      !defaultModel ||
      !EFFORTS.some((item) => item.value === defaultEffort)
    ) {
      return res.json({ error: "Elige un modelo y un esfuerzo." })
    }

    const failed = await ProfileModel.update(getAuth(req), {
      nickname,
      occupation,
      about,
      system_prompt: systemPrompt,
      default_model: defaultModel,
      default_effort: defaultEffort
    })
    res.json(
      failed ? { error: SAVE_ERROR } : { message: "Preferencias guardadas." }
    )
  }

  /** PATCH /api/profile/memory — editarla, prenderla o apagarla, o borrarla (`intent=clear`). */
  static async memory(req: Request, res: Response) {
    const clear = req.body.intent === "clear"
    const memory = clear ? "" : req.body.memory.trim()
    if (memory.length > memoryChars) {
      return res.json({
        error: `La memoria puede tener hasta ${memoryChars} caracteres.`,
        fields: { memory }
      })
    }

    const failed = await ProfileModel.update(getAuth(req), {
      memory,
      memory_enabled: req.body.enabled,
      memory_updated_at: new Date().toISOString()
    })
    if (failed) return res.json({ error: SAVE_ERROR, fields: { memory } })
    res.json({ message: clear ? "Memoria borrada." : "Memoria guardada." })
  }

  /** PATCH /api/profile/hidden-models — la lista completa (la última en llegar gana). */
  static async hiddenModels(req: Request, res: Response) {
    const { hidden } = req.body
    const { hiddenMax } = SITE.limits.models
    const valid =
      Array.isArray(hidden) &&
      hidden.every((id) => typeof id === "string" && id.length <= 300)
    if (!valid) return res.json({ error: "La lista de modelos no es válida." })

    const unique = [...new Set(hidden as string[])]
    if (unique.length > hiddenMax) {
      return res.json({ error: `Puedes ocultar hasta ${hiddenMax} modelos.` })
    }

    const failed = await ProfileModel.update(getAuth(req), {
      hidden_models: unique
    })
    res.json(failed ? { error: SAVE_ERROR } : {})
  }

  /** PATCH /api/profile/model-filter — el filtro vale también en la batalla, o no. */
  static async modelFilter(req: Request, res: Response) {
    const { inBattle } = req.body
    const failed = await ProfileModel.update(getAuth(req), {
      hide_models_in_battle: inBattle
    })
    if (failed) return res.json({ error: SAVE_ERROR })
    res.json({
      message: inBattle
        ? "El filtro vale también en la batalla."
        : "El filtro vale solo en el chat y los proyectos."
    })
  }

  /** PATCH /api/profile/model-visibility — muestra u oculta los de pago de OpenRouter. */
  static async modelVisibility(req: Request, res: Response) {
    const { showPaidModels } = req.body
    const failed = await ProfileModel.update(getAuth(req), {
      show_paid_models: showPaidModels
    })
    if (failed) return res.json({ error: SAVE_ERROR })
    res.json({
      message: showPaidModels
        ? "Ahora ves todos los modelos de OpenRouter."
        : "Ahora ves solo los modelos gratuitos."
    })
  }
}
