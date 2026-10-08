import type { Request, Response } from "express"
import { HttpError } from "@/libs/errors/http-error"
import { ProfileService } from "@/services/profile.service"
import { BaseController } from "./base.controller"

class ProfileController extends BaseController {
  /** GET /api/profile — el perfil sin claves (solo sus últimos 4). */
  show = async (req: Request, res: Response) => {
    const profile = await new ProfileService(this.auth(req)).get()
    if (!profile) throw HttpError.unauthorized()
    this.json(res, profile)
  }
}

export const profileController = new ProfileController()
