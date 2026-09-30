"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { LoaderCircleIcon } from "lucide-react"
import { FormMessage } from "@/components/form/form-message"
import { SITE } from "@/config/site"
import { deleteChats } from "@/features/chat/actions/delete-chats"
import { useActionData } from "@/hooks/use-action-data"
import type { ActionResult } from "@/types/action-result"
import { getSentFiles } from "../../actions/get-sent-files"
import { ArchivedChats } from "./archived-chats"
import { ChatTransfer } from "./chat-transfer"
import { SentDocuments, SentImages } from "./sent-files"
import { TabSection } from "./tab-section"
import { TabEmpty, TabLoading } from "./tab-status"

/** Control de datos: archivos enviados, exportar e importar, archivadas y borrar todo. */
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
      <TabSection
        title="Imágenes enviadas"
        description="Se guardan en privado; solo tú puedes verlas."
      >
        <FormMessage result={loadError} />
        {files === null ? (
          !failed && <TabLoading />
        ) : images.length === 0 ? (
          <TabEmpty>Aún no has enviado imágenes.</TabEmpty>
        ) : (
          <SentImages files={images} />
        )}
      </TabSection>

      <TabSection title="Documentos enviados">
        {files === null ? (
          !failed && <TabLoading />
        ) : documents.length === 0 ? (
          <TabEmpty>Aún no has enviado documentos.</TabEmpty>
        ) : (
          <SentDocuments files={documents} />
        )}
      </TabSection>

      <TabSection
        title="Exportar e importar"
        description="Descarga tus conversaciones (solo el texto) o trae las que tienes en ChatGPT o Claude: sube su conversations.json o el .zip de la exportación."
      >
        <ChatTransfer />
      </TabSection>

      <TabSection
        title="Conversaciones archivadas"
        description="No aparecen en el sidebar, pero siguen en el buscador."
      >
        <ArchivedChats />
      </TabSection>

      <TabSection
        title="Borrar todas las conversaciones"
        description="Se borran todos tus chats, sus mensajes y sus archivos. Tu configuración y tu historial de uso se conservan."
      >
        {confirming ? (
          <div className="flex flex-col gap-3 rounded-xl bg-warning/12 p-4">
            <p className="text-sm font-medium text-warning">
              ¿Seguro? Esto no se puede deshacer.
            </p>
            <div className="flex gap-2">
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
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className="h-9 rounded-lg px-4 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="h-10 self-start rounded-lg bg-destructive/10 px-4 text-sm font-medium text-destructive transition-colors hover:bg-destructive/15"
          >
            Borrar todas las conversaciones
          </button>
        )}
        <FormMessage result={result} />
      </TabSection>
    </>
  )
}
