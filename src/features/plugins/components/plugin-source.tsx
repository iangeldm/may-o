import { Markdown } from "@/components/markdown"

/**
 * La pestaña "Código" de un plugin: su manifiesto completo en YAML, con
 * resaltado y botón para copiar. Así se ve cómo está hecho por dentro.
 */
export function PluginSource({ source }: { source: string }) {
  return (
    <div className="rounded-2xl bg-background p-2 text-sm">
      <Markdown
        text={`\`\`\`yaml\n${source}\`\`\``}
        isWriting={false}
      />
    </div>
  )
}
