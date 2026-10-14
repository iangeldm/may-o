import { z } from "zod"
import { manifestSchema } from "@/features/plugins"

// Se genera una vez al compilar: el esquema no cambia con el uso.
export const dynamic = "force-static"

/** Público: los editores lo usan para autocompletar el manifiesto. */
export function GET() {
  return Response.json(
    z.toJSONSchema(manifestSchema, { io: "input", unrepresentable: "any" })
  )
}
