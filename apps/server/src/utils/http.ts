import { Readable } from "node:stream"
import { pipeline } from "node:stream/promises"
import {
  type UIMessageChunk,
  pipeTextStreamToResponse,
  pipeUIMessageStreamToResponse
} from "ai"
import type { Request, Response } from "express"
import { toWire } from "@/libs/ai/wire"
import { HttpError } from "@/libs/errors/http-error"
import type { RequestAuth } from "@/types/auth"

/*
 * Lo que repiten los controllers al leer una petición y escribir una
 * respuesta que no es JSON (streams del chat, texto, audio, líneas).
 */

/** Quién llama. Las rutas privadas pasan antes por `requireUser`. */
export function getAuth(req: Request): RequestAuth {
  if (!req.auth) throw HttpError.unauthorized()
  return req.auth
}

/** El stream de mensajes de `useChat` (SSE), tal como lo espera el AI SDK. */
export function sendUIStream(
  res: Response,
  stream: ReadableStream<UIMessageChunk>
) {
  return pipeUIMessageStreamToResponse({ response: res, stream })
}

/** Texto que llega por partes (el título de una conversación). */
export function sendTextStream(res: Response, stream: ReadableStream<string>) {
  return pipeTextStreamToResponse({ response: res, stream })
}

/** Bytes que llegan por partes (audio), con su tipo. */
export async function sendBytes(
  res: Response,
  stream: ReadableStream<Uint8Array>,
  contentType: string
) {
  res.setHeader("Content-Type", contentType)
  res.setHeader("Cache-Control", "no-store")
  await pipeline(Readable.fromWeb(stream), res)
}

/**
 * Objetos que llegan por partes, uno por línea en JSON (NDJSON). Si algo
 * falla a mitad, la última línea es `{ type: "error" }` con el motivo.
 */
export async function sendLines(
  res: Response,
  stream: ReadableStream<unknown>
) {
  res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8")
  res.setHeader("Cache-Control", "no-store")
  try {
    for await (const part of stream) {
      res.write(`${JSON.stringify(toWire(part))}\n`)
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Falló el modelo."
    res.write(
      `${JSON.stringify({ type: "error", error: { $error: message } })}\n`
    )
  }
  res.end()
}
