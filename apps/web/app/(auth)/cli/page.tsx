import { SITE } from "@/config/site"
import { CliAuthorize } from "@/features/user"
import { peekCliLogin } from "@/features/user/actions/cli-login"
import { buildMetadata } from "@/libs/seo"
import { getAccessToken } from "@/libs/session"

export const metadata = buildMetadata({
  title: "Autorizar mayo",
  description: `Entra a ${SITE.brand.name} desde la terminal.`,
  noindex: true
})

// `?code=ABCD-EFGH` lo pone la terminal al abrir el navegador; `?denied=1` tras cancelar.
export default async function CliPage({
  searchParams
}: {
  searchParams: Promise<{ code?: string; denied?: string }>
}) {
  const { code, denied } = await searchParams
  const [request, token] = await Promise.all([
    code ? peekCliLogin(code) : null,
    getAccessToken()
  ])

  return (
    <CliAuthorize
      request={request}
      canDeny={Boolean(token)}
      result={
        denied
          ? { info: "Cancelado: ese código ya no sirve." }
          : code && !request
            ? {
                error:
                  "Ese código no existe o ya venció. Pide otro en la terminal."
              }
            : {}
      }
    />
  )
}
