import { z } from "zod"
import { manifestSchema } from "@/features/plugins"

// Se genera una vez al compilar: el esquema no cambia con el uso.
export const dynamic = "force-static"

/**
 * El JSON Schema del manifiesto de plugins (público): los editores lo usan
 * para autocompletar y validar mientras se escribe.
 */
export function GET() {
  return Response.json(
    z.toJSONSchema(manifestSchema, { io: "input", unrepresentable: "any" })
  )
}
