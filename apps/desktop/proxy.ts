import type { NextRequest } from "next/server"
import { updateSession } from "@/libs/session-proxy"

export async function proxy(request: NextRequest) {
  return updateSession(request)
}

// Sin los archivos estáticos ni la voz local (onnxruntime y el modelo VAD).
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|ort/|voice/|icon|apple-icon|opengraph-image|manifest.webmanifest|robots.txt|sitemap.xml|.*\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|wasm|mjs|onnx)$).*)"
  ]
}
