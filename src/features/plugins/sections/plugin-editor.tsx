"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ChevronRightIcon } from "lucide-react"
import { PageBar } from "@/components/page-bar"
import { SITE } from "@/config/site"
import { AppShell, type ShellData } from "@/features/shell"
import type { ActionResult } from "@/types/action-result"
import { savePlugin } from "../actions/save-plugin"
import { CodePanel } from "../components/editor/code-panel"
import { EditorAside } from "../components/editor/editor-aside"
import { FormPanel } from "../components/editor/form-panel"
import { Segmented } from "../components/editor/inputs"
import { type EditorMode, usePluginDraft } from "../hooks/use-plugin-draft"
import type { PluginDraft } from "../libs/draft"

interface PluginEditorProps {
  shell: ShellData
  /** `null` = plugin nuevo. */
  pluginId: string | null
  initialDraft: PluginDraft
  wasPublished: boolean
  initialMode?: EditorMode
  /** El título de una extensión nueva ("Crear skill" o "Crear extensión"). */
  newTitle?: string
}

/**
 * Crear o editar una extensión con el formulario o el YAML. Al guardar abre su
 * página.
 */
export function PluginEditor({
  shell,
  pluginId,
  initialDraft,
  wasPublished,
  initialMode = "form",
  newTitle = "Crear extensión"
}: PluginEditorProps) {
  const router = useRouter()
  const editor = usePluginDraft(initialDraft, pluginId === null, initialMode)
  const [result, setResult] = useState<ActionResult>({})
  const [saving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    const next = await savePlugin(pluginId, editor.text, editor.secrets())
    setSaving(false)
    setResult(next)
    if (next.slug) router.push(`${SITE.routes.extensions}/${next.slug}`)
  }

  return (
    <AppShell data={shell}>
      {(frame) => (
        <main className="flex min-w-0 flex-1 flex-col overflow-y-auto">
          <PageBar onOpenSidebar={frame.openSidebar}>
            <Link
              href={SITE.routes.extensions}
              className="shrink-0 rounded-md px-1.5 py-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              Extensiones
            </Link>
            <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
            <p className="truncate px-1.5 font-medium">
              {pluginId ? "Editar extensión" : newTitle}
            </p>
          </PageBar>

          <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pt-4 pb-12 md:px-6 md:pt-8">
            <header className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-5xl">
                  {pluginId
                    ? editor.draft.name || "Editar extensión"
                    : newTitle}
                </h1>
                <p className="mt-2 max-w-2xl text-muted-foreground">
                  Una extensión reúne skills y, si quieres, servidores MCP. Usa
                  el formulario o escribe su código: los dos muestran lo mismo.
                </p>
              </div>
              <div className="w-64">
                <Segmented<EditorMode>
                  label="Editar con"
                  value={editor.mode}
                  options={[
                    { value: "form", label: "Formulario" },
                    { value: "code", label: "Código (YAML)" }
                  ]}
                  onChange={editor.switchMode}
                />
              </div>
            </header>

            <div className="grid gap-6 rounded-[28px] bg-sidebar p-3 md:p-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
              {editor.mode === "form" ? (
                <FormPanel editor={editor} />
              ) : (
                <CodePanel
                  code={editor.code}
                  error={editor.codeError}
                  onChange={editor.changeCode}
                />
              )}
              <EditorAside
                validation={editor.validation}
                result={result}
                saving={saving}
                onSave={save}
                wasPublished={wasPublished}
              />
            </div>
          </div>
        </main>
      )}
    </AppShell>
  )
}
