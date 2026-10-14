import type { Request, Response } from "express"
import { SkillModel } from "@/models/skill.model"
import { loadChatSkills } from "@/utils/chat-context"
import { getAuth } from "@/utils/http"

// Un id de skill (uuid); lo demás se ignora.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** /api/skills: las skills de quien llama. */
export class SkillsController {
  /** GET /api/skills — sin sus instrucciones (las lee el servidor al responder). */
  static async list(req: Request, res: Response) {
    res.json(await SkillModel.list(getAuth(req)))
  }

  /** GET /api/skills/commands — los comandos "/" de las activas. */
  static async commands(req: Request, res: Response) {
    res.json(await SkillModel.listCommands(getAuth(req)))
  }

  /**
   * GET /api/skills/chat?skillId= — las que puede usar una respuesta, con sus
   * instrucciones (`{ available, forced }`), para Work en el escritorio.
   */
  static async chat(req: Request, res: Response) {
    const skillId = String(req.query.skillId ?? "")
    res.json(
      await loadChatSkills(
        getAuth(req),
        null,
        UUID.test(skillId) ? skillId : null
      )
    )
  }
}
