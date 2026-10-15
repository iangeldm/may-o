import type { Request, Response } from "express"
import { SITE } from "@/config/site"
import { WorkShareModel } from "@/models/work-share.model"
import type { Json } from "@/types/database.types"
import { getAuth } from "@/utils/http"
import type { WorkShareBody } from "@/validators/work-shares.schema"

/*
 * Work vive en el escritorio, no aquí: compartir una conversación es subir
 * una copia ya limpia (`WorkShareBody` deja pasar solo lo que se puede
 * mostrar). La página pública la lee por `/api/shared/:shareId`, como un chat.
 */
export class WorkSharesController {
  /** GET /api/work-shares — `{ threadIds }`: las que se comparten. */
  static async list(req: Request, res: Response) {
    res.json({ threadIds: await WorkShareModel.threadIds(getAuth(req)) })
  }

  /** GET /api/work-shares/:threadId — `{ shareId, updatedAt }` o `{ shareId: null }`. */
  static async find(req: Request, res: Response) {
    const link = await WorkShareModel.find(
      getAuth(req),
      req.params.threadId as string
    )
    res.json(link ?? { shareId: null })
  }

  /** PUT /api/work-shares/:threadId — sube (o reemplaza) la copia. */
  static async save(req: Request, res: Response) {
    const body = req.body as WorkShareBody
    if (
      JSON.stringify(body.messages).length > SITE.limits.workShare.totalChars
    ) {
      return res.json({
        error: "La conversación es muy larga para compartirla."
      })
    }

    const link = await WorkShareModel.save(
      getAuth(req),
      req.params.threadId as string,
      { title: body.title, messages: body.messages as unknown as Json }
    )
    res.json(link ?? { error: "No pudimos crear el enlace." })
  }

  /** DELETE /api/work-shares/:threadId — borra la copia y corta el enlace. */
  static async remove(req: Request, res: Response) {
    const done = await WorkShareModel.delete(
      getAuth(req),
      req.params.threadId as string
    )
    res.json(done ? {} : { error: "No pudimos dejar de compartirla." })
  }
}
