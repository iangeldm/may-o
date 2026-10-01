import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { PluginEditor, emptyDraft } from "@/features/plugins"
import { loadShell } from "@/features/shell/server"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Crear extensión",
  description: `Crea skills y extensiones para ${SITE.brand.name}.`,
  noindex: true
})

/*
 * ?kind=skill: "Crear skill" (una extensión con una skill).
 * ?mode=code: abre directo en la pestaña Código.
 */
export default async function NewExtensionPage({
  searchParams
}: {
  searchParams: Promise<{ kind?: string; mode?: string }>
}) {
  const shell = await loadShell()
  if (!shell) redirect(SITE.routes.signIn)

  const { kind, mode } = await searchParams

  return (
    <PluginEditor
      shell={shell}
      pluginId={null}
      initialDraft={emptyDraft()}
      wasPublished={false}
      initialMode={mode === "code" ? "code" : "form"}
      newTitle={kind === "skill" ? "Crear skill" : "Crear extensión"}
    />
  )
}
