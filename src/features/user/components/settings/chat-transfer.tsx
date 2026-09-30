"use client"

import { type ChangeEvent, useRef, useState } from "react"
import { DownloadIcon, LoaderCircleIcon, UploadIcon } from "lucide-react"
import { FormMessage } from "@/components/form/form-message"
import { SITE } from "@/config/site"
import { exportChats } from "@/features/chat/actions/export-chats"
import { importChats } from "@/features/chat/actions/import-chats"
import type { ActionResult } from "@/types/action-result"
import {
  chatToMarkdown,
  importBatches,
  markdownFileName,
  parseChatExport
} from "../../libs/chat-archive"

const BUTTON =
  "flex h-10 items-center gap-2 rounded-lg bg-sidebar px-4 text-sm font-medium transition-colors hover:bg-muted disabled:opacity-60"

/**
 * Descargar tus conversaciones (JSON o Markdown) y traer las de ChatGPT o
 * Claude (su `conversations.json`, o el .zip tal como lo descargas).
 */
export function ChatTransfer() {
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState<"json" | "markdown" | "import" | null>(null)
  const [progress, setProgress] = useState("")
  const [result, setResult] = useState<ActionResult>({})

  async function download(format: "json" | "markdown") {
    setBusy(format)
    setResult({})
    try {
      const chats = await exportChats()
      if (chats.length === 0) {
        setResult({ info: "Aún no tienes conversaciones para exportar." })
      } else if (format === "json") {
        const json = JSON.stringify({ exportedAt: new Date(), chats }, null, 2)
        save(new Blob([json], { type: "application/json" }), "json")
      } else {
        // Se carga solo al usarla.
        const { default: JSZip } = await import("jszip")
        const zip = new JSZip()
        chats.forEach((chat, index) =>
          zip.file(markdownFileName(chat, index), chatToMarkdown(chat))
        )
        save(await zip.generateAsync({ type: "blob" }), "zip")
      }
    } catch {
      setResult({ error: "No pudimos exportar. Intenta de nuevo." })
    }
    setBusy(null)
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return

    setBusy("import")
    setResult({})
    try {
      const parsed = parseChatExport(JSON.parse(await readExport(file)))
      if (!parsed || parsed.chats.length === 0) {
        setResult({
          error:
            "Ese archivo no es una exportación de ChatGPT o Claude (busca conversations.json)."
        })
      } else {
        const batches = importBatches(parsed.chats)
        let imported = 0
        let failed = 0
        for (const batch of batches) {
          setProgress(
            `Importando ${imported + failed} de ${parsed.chats.length}…`
          )
          const response = await importChats(batch)
          if (response.error) failed += batch.length
          else imported += response.imported ?? 0
        }
        setResult(
          failed > 0
            ? {
                warning: `Se importaron ${imported} de ${parsed.chats.length} conversaciones de ${parsed.source}. ${failed} no se pudieron guardar.`
              }
            : {
                message: `Listo: ${imported} conversaciones de ${parsed.source}. Ya están en tu sidebar.`
              }
        )
      }
    } catch {
      setResult({ error: "No pudimos leer el archivo." })
    }
    setProgress("")
    setBusy(null)
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => download("json")}
          className={BUTTON}
        >
          {busy === "json" ? <Spinner /> : <DownloadIcon className="size-4" />}
          Exportar JSON
        </button>
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => download("markdown")}
          className={BUTTON}
        >
          {busy === "markdown" ? (
            <Spinner />
          ) : (
            <DownloadIcon className="size-4" />
          )}
          Exportar Markdown (.zip)
        </button>
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => fileRef.current?.click()}
          className={BUTTON}
        >
          {busy === "import" ? <Spinner /> : <UploadIcon className="size-4" />}
          {progress || "Importar de ChatGPT o Claude"}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,.zip,application/json,application/zip"
          onChange={upload}
          className="sr-only"
          tabIndex={-1}
          aria-hidden
        />
      </div>
      <FormMessage result={result} />
    </div>
  )
}

function Spinner() {
  return <LoaderCircleIcon className="size-4 animate-spin" />
}

// El texto de `conversations.json`, suelto o dentro del .zip de la exportación.
async function readExport(file: File): Promise<string> {
  if (!file.name.toLowerCase().endsWith(".zip")) return file.text()

  const { default: JSZip } = await import("jszip")
  const zip = await JSZip.loadAsync(file)
  const entry = Object.values(zip.files).find((item) =>
    item.name.toLowerCase().endsWith("conversations.json")
  )
  if (!entry) throw new Error("Sin conversations.json")
  return entry.async("string")
}

function save(blob: Blob, extension: "json" | "zip") {
  const date = new Date().toISOString().slice(0, 10)
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = `${SITE.brand.name.toLowerCase()}-conversaciones-${date}.${extension}`
  link.click()
  URL.revokeObjectURL(url)
}
