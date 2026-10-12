"use client"

import { useState } from "react"
import {
  BookOpenIcon,
  ChevronDownIcon,
  FileTextIcon,
  KeyRoundIcon,
  PlugIcon,
  ShieldQuestionIcon
} from "lucide-react"
import { plural } from "@/libs/format"
import type { Manifest } from "../libs/manifest"

const AUTH_LABELS = {
  none: "Sin clave",
  bearer: "Pide un token",
  header: "Pide una clave",
  oauth: "Inicias sesión en el servicio"
}

export function PluginContents({ manifest }: { manifest: Manifest }) {
  return (
    <div className="flex flex-col gap-6">
      {manifest.skills.length > 0 && (
        <section>
          <h2 className="px-1 pb-2 text-xs font-medium text-muted-foreground">
            Skills
          </h2>
          <ul className="flex flex-col gap-2">
            {manifest.skills.map((skill) => (
              <SkillItem
                key={skill.name}
                skill={skill}
              />
            ))}
          </ul>
        </section>
      )}

      {manifest.mcp.length > 0 && (
        <section>
          <h2 className="px-1 pb-2 text-xs font-medium text-muted-foreground">
            Servidores MCP
          </h2>
          <ul className="flex flex-col gap-2">
            {manifest.mcp.map((server) => (
              <li
                key={server.name}
                className="rounded-2xl bg-background p-4"
              >
                <div className="flex items-center gap-2.5">
                  <PlugIcon className="size-4 shrink-0 text-muted-foreground" />
                  <p className="min-w-0 flex-1 truncate font-medium">
                    {server.name}
                  </p>
                  <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                    <KeyRoundIcon className="size-3" />
                    {AUTH_LABELS[server.auth]}
                  </span>
                </div>
                <p className="mt-1 truncate pl-6.5 font-mono text-xs text-muted-foreground">
                  {server.url}
                </p>
              </li>
            ))}
          </ul>
          <p className="mt-2 flex items-start gap-2 px-1 text-xs leading-relaxed text-muted-foreground">
            <ShieldQuestionIcon className="mt-px size-3.5 shrink-0" />
            Sus herramientas que pueden cambiar algo te piden permiso antes de
            usarse.
          </p>
        </section>
      )}
    </div>
  )
}

/** Una skill: nombre, comando, cuándo usarla y (al abrirla) sus instrucciones. */
function SkillItem({ skill }: { skill: Manifest["skills"][number] }) {
  const [open, setOpen] = useState(false)

  return (
    <li className="rounded-2xl bg-background">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-start gap-2.5 p-4 text-left"
      >
        <BookOpenIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{skill.name}</span>
            {skill.command && (
              <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs">
                /{skill.command}
              </code>
            )}
          </span>
          {skill.description && (
            <span className="mt-0.5 block text-sm text-muted-foreground">
              {skill.description}
            </span>
          )}
          {(skill.files?.length ?? 0) > 0 && (
            <span className="mt-1 block text-xs text-muted-foreground">
              + {plural(skill.files.length, "guía", "guías")}
            </span>
          )}
        </span>
        <ChevronDownIcon
          className={`mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div className="mx-4 mb-4 flex flex-col gap-2">
          <pre className="max-h-72 overflow-auto rounded-lg bg-sidebar px-3 py-2.5 font-sans text-sm leading-relaxed whitespace-pre-wrap">
            {skill.instructions}
          </pre>
          {/* Las extensiones guardadas antes de los archivos no traen `files`. */}
          {(skill.files ?? []).map((file) => (
            <details
              key={file.path}
              className="rounded-lg bg-sidebar"
            >
              <summary className="flex cursor-pointer items-center gap-2 px-3 py-2 font-mono text-xs text-muted-foreground">
                <FileTextIcon className="size-3.5 shrink-0" />
                {file.path}
              </summary>
              <pre className="max-h-60 overflow-auto px-3 pb-2.5 font-sans text-sm leading-relaxed whitespace-pre-wrap">
                {file.content}
              </pre>
            </details>
          ))}
        </div>
      )}
    </li>
  )
}
