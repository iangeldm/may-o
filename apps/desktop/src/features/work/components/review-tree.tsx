"use client"

import { useEffect, useState } from "react"
import {
  ArrowLeftIcon,
  ChevronRightIcon,
  FileIcon,
  FolderIcon
} from "lucide-react"
import { CodeView } from "@/components/markdown"
import { cn } from "@/libs/utils"
import { getWorkFilePreview } from "../actions/get-work-file-preview"
import { getWorkTree } from "../actions/get-work-tree"
import type { ReviewFile, TreeEntry } from "../types"
import { STATUS_MARKS } from "./review-file"

interface ReviewTreeProps {
  projectId: string
  /** Los cambiados: se marcan, y abrirlos lleva a su diff. */
  changes: ReviewFile[]
  onOpenChange: (file: string) => void
}

/**
 * El árbol del proyecto, carpeta por carpeta (se cargan al abrirlas). Los
 * archivos cambiados llevan su marca y abren su diff; los demás se ven aquí
 * mismo, solo lectura.
 */
export function ReviewTree({
  projectId,
  changes,
  onOpenChange
}: ReviewTreeProps) {
  const [preview, setPreview] = useState<string | null>(null)
  const byPath = new Map(changes.map((item) => [item.path, item]))
  // Una carpeta con algo cambiado adentro lleva un punto.
  const changedDirs = new Set(
    changes.flatMap((item) =>
      item.path
        .split("/")
        .slice(0, -1)
        .map((_, index, parts) => parts.slice(0, index + 1).join("/"))
    )
  )

  if (preview) {
    return (
      <FilePreview
        projectId={projectId}
        file={preview}
        onBack={() => setPreview(null)}
      />
    )
  }

  return (
    <ul
      aria-label="Archivos del proyecto"
      className="p-2"
    >
      <Folder
        projectId={projectId}
        dir=""
        depth={0}
        byPath={byPath}
        changedDirs={changedDirs}
        onFile={(file) =>
          byPath.has(file) ? onOpenChange(file) : setPreview(file)
        }
      />
    </ul>
  )
}

interface FolderProps {
  projectId: string
  dir: string
  depth: number
  byPath: Map<string, ReviewFile>
  changedDirs: Set<string>
  onFile: (file: string) => void
}

function Folder({
  projectId,
  dir,
  depth,
  byPath,
  changedDirs,
  onFile
}: FolderProps) {
  const [entries, setEntries] = useState<TreeEntry[] | null>(null)
  const [open, setOpen] = useState<Set<string>>(new Set())

  useEffect(() => {
    let alive = true
    void getWorkTree(projectId, dir).then((found) => alive && setEntries(found))
    return () => {
      alive = false
    }
  }, [projectId, dir])

  if (!entries) {
    return (
      <li
        className="py-1 text-xs text-muted-foreground"
        style={{ paddingLeft: depth * 14 + 26 }}
      >
        Cargando…
      </li>
    )
  }
  if (entries.length === 0 && depth > 0) {
    return (
      <li
        className="py-1 text-xs text-muted-foreground"
        style={{ paddingLeft: depth * 14 + 26 }}
      >
        Vacía
      </li>
    )
  }

  return entries.map((entry) => {
    const expanded = open.has(entry.path)
    const change = byPath.get(entry.path)
    const mark = change ? STATUS_MARKS[change.status] : null
    return (
      <li key={entry.path}>
        <button
          type="button"
          aria-expanded={entry.dir ? expanded : undefined}
          onClick={() =>
            entry.dir
              ? setOpen((current) => {
                  const next = new Set(current)
                  if (next.has(entry.path)) next.delete(entry.path)
                  else next.add(entry.path)
                  return next
                })
              : onFile(entry.path)
          }
          style={{ paddingLeft: depth * 14 + 8 }}
          className="flex w-full items-center gap-1.5 rounded-xl py-1 pr-2 text-left text-sm transition-colors hover:bg-muted"
        >
          {entry.dir ? (
            <>
              <ChevronRightIcon
                className={cn(
                  "size-3.5 shrink-0 text-muted-foreground transition-transform",
                  expanded && "rotate-90"
                )}
              />
              <FolderIcon className="size-4 shrink-0 text-muted-foreground" />
            </>
          ) : (
            <>
              <span className="w-3.5 shrink-0" />
              <FileIcon className="size-4 shrink-0 text-muted-foreground" />
            </>
          )}
          <span className={cn("min-w-0 truncate", change && "font-medium")}>
            {entry.name}
          </span>
          {mark && (
            <span
              title={mark.label}
              className={cn("ml-auto text-xs font-semibold", mark.tone)}
            >
              {mark.letter}
            </span>
          )}
          {entry.dir && changedDirs.has(entry.path) && (
            <span
              aria-label="Tiene cambios"
              className="ml-auto size-1.5 rounded-full bg-warning"
            />
          )}
        </button>
        {entry.dir && expanded && (
          <ul>
            <Folder
              projectId={projectId}
              dir={entry.path}
              depth={depth + 1}
              byPath={byPath}
              changedDirs={changedDirs}
              onFile={onFile}
            />
          </ul>
        )}
      </li>
    )
  })
}

function FilePreview({
  projectId,
  file,
  onBack
}: {
  projectId: string
  file: string
  onBack: () => void
}) {
  const [data, setData] = useState<{
    text: string | null
    reason: string | null
  } | null>(null)

  useEffect(() => {
    let alive = true
    void getWorkFilePreview(projectId, file).then(
      (found) => alive && setData(found)
    )
    return () => {
      alive = false
    }
  }, [projectId, file])

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-10 shrink-0 items-center gap-2 px-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Volver al árbol"
          className="rounded-[9px] p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <ArrowLeftIcon className="size-4" />
        </button>
        <p className="min-w-0 truncate text-sm font-medium">{file}</p>
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-2 pb-3">
        {!data ? (
          <p className="px-2 text-xs text-muted-foreground">Cargando…</p>
        ) : data.text === null ? (
          <p className="px-2 text-xs text-muted-foreground">{data.reason}</p>
        ) : (
          <CodeView
            code={data.text}
            language={languageOf(file)}
            isWriting={false}
          />
        )}
      </div>
    </div>
  )
}

function languageOf(file: string) {
  const extension = file.split(".").pop()?.toLowerCase() ?? ""
  const known: Record<string, string> = {
    ts: "typescript",
    tsx: "tsx",
    js: "javascript",
    jsx: "jsx",
    mjs: "javascript",
    cjs: "javascript",
    json: "json",
    md: "markdown",
    css: "css",
    html: "html",
    py: "python",
    go: "go",
    rs: "rust",
    yml: "yaml",
    yaml: "yaml",
    sh: "bash",
    ps1: "powershell",
    sql: "sql",
    toml: "toml"
  }
  return known[extension] ?? "text"
}
