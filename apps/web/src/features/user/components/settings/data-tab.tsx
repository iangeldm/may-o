"use client"

import { useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArchiveIcon,
  ArrowDownUpIcon,
  FileTextIcon,
  ImageIcon,
  LoaderCircleIcon
} from "lucide-react"
import { FormMessage } from "@/components/form/form-message"
import { SITE } from "@/config/site"
import { deleteChats } from "@/features/chat/actions/delete-chats"
import { useActionData } from "@/hooks/use-action-data"
import type { ActionResult } from "@/types/action-result"
import { getSentFiles } from "../../actions/get-sent-files"
import type { SentFile } from "../../types"
import { ArchivedChats } from "./archived-chats"
import { ChatTransfer } from "./chat-transfer"
import { SettingDisclosure, SettingRow, SettingsCard } from "./setting-rows"
import { TabSection } from "./tab-section"
import { TabEmpty, TabLoading } from "./tab-status"

/** Control de datos: exportar e importar, archivadas, archivos enviados y borrar todo. */
export function DataTab() {
  const router = useRouter()
  const { data: files, failed, setData: setFiles } = useActionData(getSentFiles)
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [result, setResult] = useState<ActionResult>({})

  async function removeAll() {
    setDeleting(true)
    const response = await deleteChats()
    setDeleting(false)
    setConfirming(false)
    setResult(response)
    if (!response.error) {
      setFiles([])
      router.push(SITE.routes.chat)
    }
  }

  const loadError: ActionResult = failed
    ? { error: "No pudimos cargar tus archivos. Cierra y vuelve a abrir." }
    : {}
  const images = (files ?? []).filter((file) =>
    file.mediaType.startsWith("image/")
  )
  const documents = (files ?? []).filter(
    (file) => !file.mediaType.startsWith("image/")
  )

  return (
    <>
      <TabSection title="Tus conversaciones">
        <SettingsCard>
          <SettingDisclosure
            title="Exportar e importar"
            hint="Descarga tus conversaciones o trae las de ChatGPT o Claude."
            icon={<ArrowDownUpIcon className="size-4" />}
          >
            <p className="text-xs leading-relaxed text-muted-foreground">
              Se exporta solo el texto. Para importar, sube el
              conversations.json o el .zip tal como lo descargas de ChatGPT o
              Claude.
            </p>
            <ChatTransfer />
          </SettingDisclosure>
          <SettingDisclosure
            lazy
            title="Archivadas"
            hint="No aparecen en el sidebar, pero siguen en el buscador."
            icon={<ArchiveIcon className="size-4" />}
          >
            <ArchivedChats />
          </SettingDisclosure>
        </SettingsCard>
      </TabSection>

      <TabSection
        title="Archivos enviados"
        description="Se guardan en privado; solo tú puedes verlos."
      >
        <FormMessage result={loadError} />
        <SettingsCard>
          <SettingDisclosure
            title="Imágenes"
            icon={<ImageIcon className="size-4" />}
            summary={files === null ? undefined : String(images.length)}
          >
            {files === null ? (
              !failed && <TabLoading />
            ) : images.length === 0 ? (
              <TabEmpty bare>Aún no has enviado imágenes.</TabEmpty>
            ) : (
              <SentImages files={images} />
            )}
          </SettingDisclosure>
          <SettingDisclosure
            title="Documentos"
            icon={<FileTextIcon className="size-4" />}
            summary={files === null ? undefined : String(documents.length)}
          >
            {files === null ? (
              !failed && <TabLoading />
            ) : documents.length === 0 ? (
              <TabEmpty bare>Aún no has enviado documentos.</TabEmpty>
            ) : (
              <SentDocuments files={documents} />
            )}
          </SettingDisclosure>
        </SettingsCard>
      </TabSection>

      <TabSection title="Borrar">
        <SettingsCard>
          <SettingRow
            title="Borrar todas las conversaciones"
            hint="Se borran tus chats, sus mensajes y sus archivos. Tu configuración y tu historial de uso se conservan."
          >
            {!confirming && (
              <button
                type="button"
                onClick={() => setConfirming(true)}
                className="h-9 rounded-lg bg-destructive/10 px-4 text-sm font-medium text-destructive transition-colors hover:bg-destructive/15"
              >
                Borrar todo
              </button>
            )}
          </SettingRow>
          {confirming && (
            <div className="flex flex-wrap items-center gap-3 bg-warning/12 px-4 py-3">
              <p className="flex-1 basis-48 text-sm font-medium text-warning">
                ¿Seguro? Esto no se puede deshacer.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirming(false)}
                  className="h-9 rounded-lg px-4 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={removeAll}
                  disabled={deleting}
                  className="flex h-9 items-center gap-2 rounded-lg bg-destructive px-4 text-sm font-medium text-white transition hover:opacity-85 disabled:opacity-60 dark:text-black"
                >
                  {deleting && (
                    <LoaderCircleIcon className="size-4 animate-spin" />
                  )}
                  Sí, borrar todo
                </button>
              </div>
            </div>
          )}
        </SettingsCard>
        <FormMessage result={result} />
      </TabSection>
    </>
  )
}

/** Las imágenes, en cuadros; cada una abre su enlace firmado. */
function SentImages({ files }: { files: SentFile[] }) {
  return (
    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {files.map((file, index) => (
        <li key={`${file.url}-${index}`}>
          <a
            href={file.url}
            target="_blank"
            rel="noreferrer"
            title={`${file.filename} · ${file.chatTitle}`}
            className="block overflow-hidden rounded-xl bg-background transition-opacity hover:opacity-85"
          >
            <Image
              src={file.url}
              alt={file.filename}
              width={160}
              height={160}
              unoptimized
              className="aspect-square w-full object-cover"
            />
          </a>
        </li>
      ))}
    </ul>
  )
}

/** Los documentos, con el chat donde se enviaron. */
function SentDocuments({ files }: { files: SentFile[] }) {
  return (
    <ul className="-mx-2 flex flex-col">
      {files.map((file, index) => (
        <li
          key={`${file.url}-${index}`}
          className="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-muted"
        >
          <FileTextIcon className="size-4 shrink-0 text-muted-foreground" />
          <a
            href={file.url}
            target="_blank"
            rel="noreferrer"
            className="min-w-0 flex-1 truncate text-sm font-medium hover:underline"
          >
            {file.filename}
          </a>
          <Link
            href={`${SITE.routes.chat}/${file.chatId}`}
            className="max-w-40 shrink-0 truncate text-xs text-muted-foreground hover:text-foreground"
          >
            {file.chatTitle}
          </Link>
        </li>
      ))}
    </ul>
  )
}
