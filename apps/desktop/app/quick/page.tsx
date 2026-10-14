import { QuickLauncher } from "@/features/desktop"
import { buildMetadata } from "@/libs/seo"

export const metadata = buildMetadata({
  title: "Preguntar rápido",
  description: "El invocador rápido de May-O Desktop.",
  noindex: true
})

/** La ventana del invocador rápido (electron/quick.ts la abre con un atajo global). */
export default function QuickPage() {
  return <QuickLauncher />
}
