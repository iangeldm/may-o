"use client"

import { cn } from "@/libs/utils"

/*
 * Lo que hizo un paso del agente, como se leería en una terminal o un editor:
 * el comando con su salida, o las líneas que cambió un archivo.
 */

type Input = Record<string, unknown>

/** Las que se ven mejor como terminal o diff que como campos. */
export function hasWorkDetail(name: string): boolean {
  return [
    "sh_run",
    "sh_start",
    "fs_edit",
    "fs_multi_edit",
    "fs_write",
    "apply_patch",
    "github_publish"
  ].includes(name)
}

interface WorkDetailProps {
  name: string
  input: Input
  /** `undefined` mientras corre o si falló. */
  output?: unknown
}

export function WorkDetail({ name, input, output }: WorkDetailProps) {
  const result = (output ?? {}) as Record<string, unknown>
  if (name === "sh_run" || name === "sh_start") {
    return (
      <TerminalBlock
        command={String(input.command ?? "")}
        output={typeof result.output === "string" ? result.output : ""}
        exitCode={typeof result.exitCode === "number" ? result.exitCode : null}
        cwd={typeof result.cwd === "string" ? result.cwd : undefined}
      />
    )
  }
  if (name === "sh_read" && typeof result.output === "string") {
    return (
      <TerminalBlock
        command={String(result.command ?? "")}
        output={result.output}
        exitCode={typeof result.exitCode === "number" ? result.exitCode : null}
      />
    )
  }
  // El diff real del archivo (lo devuelve el motor al editar o reemplazar).
  if (typeof result.diff === "string" && result.diff.includes("@@")) {
    return <UnifiedDiff patch={result.diff} />
  }
  if (name === "fs_edit") {
    return (
      <FileDiff
        before={String(input.oldText ?? "")}
        after={String(input.newText ?? "")}
      />
    )
  }
  if (name === "apply_patch") {
    return <UnifiedDiff patch={String(input.patch ?? "")} />
  }
  if (name === "fs_write") {
    return (
      <FileDiff
        before=""
        after={String(input.content ?? "")}
        maxLines={14}
      />
    )
  }
  if (name === "github_publish") {
    return (
      <Publication
        title={typeof input.title === "string" ? input.title : null}
        body={String(input.body ?? "")}
        url={typeof result.url === "string" ? result.url : null}
      />
    )
  }
  if (name === "fs_list" && typeof result.tree === "string") {
    return <Mono text={result.tree} />
  }
  return null
}

/** Una terminal: el comando, su salida y si terminó bien. */
function TerminalBlock({
  command,
  output,
  exitCode,
  cwd
}: {
  command: string
  output: string
  exitCode: number | null
  cwd?: string
}) {
  return (
    <div className="overflow-hidden rounded-lg bg-sidebar font-mono text-xs">
      <div className="flex items-start gap-2 px-3 py-2">
        <span
          aria-hidden
          className="text-muted-foreground"
        >
          ❯
        </span>
        <code className="min-w-0 flex-1 break-words whitespace-pre-wrap">
          {command}
        </code>
        {exitCode !== null && (
          <span
            className={cn(
              "shrink-0 tabular-nums",
              exitCode === 0 ? "text-muted-foreground" : "text-destructive"
            )}
          >
            {exitCode === 0 ? "ok" : `código ${exitCode}`}
          </span>
        )}
      </div>
      {cwd && (
        <p className="truncate px-3 pb-1 text-[11px] text-muted-foreground">
          {cwd}
        </p>
      )}
      {output.trim() && (
        <pre className="max-h-72 overflow-auto px-3 pt-1 pb-3 break-words whitespace-pre-wrap text-muted-foreground">
          {output.trimEnd()}
        </pre>
      )}
    </div>
  )
}

/** Las líneas que salen (−) y las que entran (+). */
function FileDiff({
  before,
  after,
  maxLines = 40
}: {
  before: string
  after: string
  maxLines?: number
}) {
  const removed = before ? before.split(/\r?\n/) : []
  const added = after ? after.split(/\r?\n/) : []
  const lines = [
    ...removed.map((text) => ({ sign: "−", text, tone: "removed" as const })),
    ...added.map((text) => ({ sign: "+", text, tone: "added" as const }))
  ]
  const shown = lines.slice(0, maxLines)
  return (
    <div className="max-h-72 overflow-auto rounded-lg bg-sidebar py-2 font-mono text-xs">
      {shown.map((line, index) => (
        <div
          key={index}
          className={cn(
            "flex gap-2 px-3",
            line.tone === "removed" && "bg-destructive/8 text-destructive",
            line.tone === "added" && "bg-success/8 text-success"
          )}
        >
          <span aria-hidden>{line.sign}</span>
          <span className="min-w-0 flex-1 break-words whitespace-pre-wrap">
            {line.text || " "}
          </span>
        </div>
      ))}
      {lines.length > shown.length && (
        <p className="px-3 pt-1 text-muted-foreground">
          … {lines.length - shown.length} líneas más
        </p>
      )}
    </div>
  )
}

/** Un diff unificado: contexto, líneas que salen (−) y que entran (+). */
function UnifiedDiff({ patch }: { patch: string }) {
  // Con varios archivos (apply_patch), el nombre de cada uno como título.
  const several = (patch.match(/^\+\+\+ /gm) ?? []).length > 1
  const lines = patch
    .split(/\r?\n/)
    .filter(
      (line) =>
        !line.startsWith("===") &&
        !line.startsWith("---") &&
        (several || !line.startsWith("+++")) &&
        !line.startsWith("Index:") &&
        !line.startsWith("\\")
    )
  return (
    <div className="max-h-80 overflow-auto rounded-lg bg-sidebar py-2 font-mono text-xs">
      {lines.map((line, index) => {
        if (line.startsWith("+++ ")) {
          return (
            <div
              key={index}
              className="px-3 pt-2 pb-1 font-medium text-foreground first:pt-0"
            >
              {line.slice(4).trim()}
            </div>
          )
        }
        const hunk = line.startsWith("@@")
        const tone = hunk
          ? "text-muted-foreground"
          : line.startsWith("+")
            ? "bg-success/8 text-success"
            : line.startsWith("-")
              ? "bg-destructive/8 text-destructive"
              : "text-muted-foreground"
        return (
          <div
            key={index}
            className={cn("flex gap-2 px-3", tone)}
          >
            <span className="min-w-0 flex-1 break-words whitespace-pre-wrap">
              {hunk ? "⋯" : line || " "}
            </span>
          </div>
        )
      })}
    </div>
  )
}

/** Lo que se publica en GitHub (título y texto) y, ya publicado, su enlace. */
function Publication({
  title,
  body,
  url
}: {
  title: string | null
  body: string
  url: string | null
}) {
  return (
    <div className="flex flex-col gap-1.5 rounded-lg bg-sidebar px-3 py-2 text-xs">
      {title && <p className="font-medium text-foreground">{title}</p>}
      {body.trim() && (
        <pre className="max-h-60 overflow-auto font-sans break-words whitespace-pre-wrap text-muted-foreground">
          {body.trim()}
        </pre>
      )}
      {url && (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="truncate font-medium text-foreground underline-offset-4 hover:underline"
        >
          {url}
        </a>
      )}
    </div>
  )
}

function Mono({ text }: { text: string }) {
  return (
    <pre className="max-h-72 overflow-auto rounded-lg bg-sidebar px-3 py-2 font-mono text-xs whitespace-pre text-muted-foreground">
      {text}
    </pre>
  )
}
