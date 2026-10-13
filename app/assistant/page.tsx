import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { AssistantHost } from "@/features/assistant"
import { getModels } from "@/features/chat/actions/get-models"
import { getLocalModels } from "@/features/work/actions/get-local-models"
import { getWorkProfile } from "@/features/work/server"
import { BROWSER_PREFIX } from "@/libs/ai/browser/catalog"
import { DEFAULT_MODEL, findModel } from "@/libs/ai/models"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Asistente",
  description: "El asistente de voz de May-O Desktop.",
  noindex: true
})

/** La ventana escondida del asistente de voz (electron/assistant.ts la abre). */
export default async function AssistantPage() {
  // Sin red, la copia del perfil: la voz sigue con un modelo local.
  const profile = await getWorkProfile()
  if (!profile) redirect(SITE.routes.signIn)

  /*
   * El modelo predeterminado de la persona (y si sabe usar herramientas). Los
   * del navegador (WebLLM) no sirven aquí: van sin herramientas ni servidor.
   */
  // Los de la cuenta y los de este equipo (locales y claves propias).
  const [account, local] = await Promise.all([getModels(), getLocalModels()])
  const models = [...local.models, ...account.models]
  const id = profile.defaultModel
  const model =
    id && !id.startsWith(BROWSER_PREFIX)
      ? findModel([DEFAULT_MODEL, ...models], id)
      : DEFAULT_MODEL

  return (
    <AssistantHost
      model={model}
      models={models.filter((item) => !item.id.startsWith(BROWSER_PREFIX))}
    />
  )
}
