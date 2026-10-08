import { Readable } from "node:stream"
import { pipeline } from "node:stream/promises"
import {
  type UIMessageChunk,
  pipeTextStreamToResponse,
  pipeUIMessageStreamToResponse
} from "ai"
import type { Request, Response } from "express"
import { HttpError } from "@/libs/errors/http-error"
import type { RequestAuth } from "@/types/auth"

/*
 * Un controller traduce HTTP ↔ services: lee lo que ya validó el middleware,
 * llama a un service y escribe la respuesta (JSON, un stream o audio). No
 * tiene lógica de negocio ni toca la base de datos. Sus métodos son funciones
 * flecha para poder pasarlos al router sin perder `this`.
 */
export abstract class BaseController {
  /** Quién llama. Las rutas privadas pasan antes por `requireUser`. */
  protected auth(req: Request): RequestAuth {
    if (!req.auth) throw HttpError.unauthorized()
    return req.auth
  }

  protected json(res: Response, data: unknown, status = 200) {
    res.status(status).json(data)
  }

  /** El stream de mensajes de `useChat` (SSE), tal como lo espera el AI SDK. */
  protected sendUIStream(
    res: Response,
    stream: ReadableStream<UIMessageChunk>
  ) {
    return pipeUIMessageStreamToResponse({ response: res, stream })
  }

  /** Texto que llega por partes (el título de una conversación). */
  protected sendTextStream(res: Response, stream: ReadableStream<string>) {
    return pipeTextStreamToResponse({ response: res, stream })
  }

  /** Bytes que llegan por partes (audio), con su tipo. */
  protected async sendBytes(
    res: Response,
    stream: ReadableStream<Uint8Array>,
    contentType: string
  ) {
    res.setHeader("Content-Type", contentType)
    res.setHeader("Cache-Control", "no-store")
    await pipeline(Readable.fromWeb(stream), res)
  }
}
