"use client"

import { PlusIcon } from "lucide-react"
import { SITE } from "@/config/site"
import type { PluginDraftState } from "../../hooks/use-plugin-draft"
import { GeneralFields } from "./general-fields"
import { ServerFields } from "./server-fields"
import { SkillFields } from "./skill-fields"

/** La pestaña "Formulario": lo general, las skills y los servidores MCP. */
export function FormPanel({ editor }: { editor: PluginDraftState }) {
  const { draft } = editor

  return (
    <div className="flex flex-col gap-6">
      <GeneralFields editor={editor} />

      <section className="flex flex-col gap-3">
        <div className="px-1">
          <h2 className="font-medium">Skills</h2>
          <p className="text-sm text-muted-foreground">
            Instrucciones que {SITE.brand.name} sigue cuando sirven o cuando
            escribes su comando con “/”.
          </p>
        </div>
        <ul className="flex flex-col gap-3">
          {draft.skills.map((skill) => (
            <SkillFields
              key={skill.key}
              skill={skill}
              onChange={(patch) => editor.updateSkill(skill.key, patch)}
              onRemove={() => editor.removeSkill(skill.key)}
            />
          ))}
        </ul>
        <AddButton onClick={editor.addSkill}>Agregar skill</AddButton>
      </section>

      <section className="flex flex-col gap-3">
        <div className="px-1">
          <h2 className="font-medium">Servidores MCP (opcional)</h2>
          <p className="text-sm text-muted-foreground">
            Le dan herramientas a la IA: buscar, consultar una app, actuar. Solo
            servidores públicos por https://.
          </p>
        </div>
        {draft.mcp.length > 0 && (
          <ul className="flex flex-col gap-3">
            {draft.mcp.map((server) => (
              <ServerFields
                key={server.key}
                server={server}
                onChange={(patch) => editor.updateServer(server.key, patch)}
                onRemove={() => editor.removeServer(server.key)}
              />
            ))}
          </ul>
        )}
        <AddButton onClick={editor.addServer}>Agregar servidor MCP</AddButton>
      </section>
    </div>
  )
}

function AddButton({
  onClick,
  children
}: {
  onClick: () => void
  children: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-11 items-center justify-center gap-2 rounded-2xl bg-background/60 text-sm font-medium text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
    >
      <PlusIcon className="size-4" />
      {children}
    </button>
  )
}
