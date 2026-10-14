import { z } from "zod"
import { formText } from "./common.schema"

/* Extensiones (plugins), conectores MCP y permisos de herramientas. */

const secrets = z
  .record(z.string(), z.unknown())
  .default({})
  .transform((value) =>
    Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, String(item ?? "")])
    )
  )

export const SlugParams = z.object({ slug: z.string().max(80) })

export const InstallBody = z.object({ secrets })

export const SavePluginBody = z.object({
  id: z.string().max(64).nullish(),
  text: z.string().default(""),
  secrets
})

export const ReviewBody = z.object({
  reviewedAt: z.string().max(64),
  decision: z.enum(["published", "rejected"]),
  note: z.string().default("")
})

export const ConnectionBody = z.object({
  id: z.string().max(64).nullish(),
  name: formText,
  url: formText,
  authType: formText,
  headerName: formText,
  secret: formText
})

export const CatalogParams = z.object({ catalogId: z.string().max(64) })

export const ApprovalBody = z.object({ approval: z.string() })

export const EnabledBody = z.object({ enabled: z.boolean() })

export const ToolBody = z.object({ tool: z.string() })

export const CallToolBody = z.object({
  tool: z.string().max(200),
  input: z.unknown()
})

export const ToolParams = z.object({ tool: z.string().max(200) })

export const OAuthFinishBody = z.object({
  code: z.string("No se completó el inicio de sesión.").max(4000),
  state: z.string("No se completó el inicio de sesión.").max(1000)
})
