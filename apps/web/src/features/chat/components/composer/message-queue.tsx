import { XIcon } from "lucide-react"
import {
  Queue,
  QueueItem,
  QueueItemAction,
  QueueItemActions,
  QueueItemAttachment,
  QueueItemContent,
  QueueItemFile,
  QueueItemIndicator,
  QueueList,
  QueueSection,
  QueueSectionContent,
  QueueSectionLabel,
  QueueSectionTrigger
} from "@/components/ai-elements/queue"
import type { QueuedMessage } from "../../types"

/** Mensajes escritos mientras la IA respondía, esperando su turno. */
export function MessageQueue({
  queue,
  onRemove
}: {
  queue: QueuedMessage[]
  onRemove: (id: string) => void
}) {
  if (queue.length === 0) return null

  return (
    <Queue className="mb-2 rounded-2xl bg-sidebar px-2 py-1.5 shadow-none">
      <QueueSection>
        <QueueSectionTrigger className="bg-transparent px-2 py-1.5">
          <QueueSectionLabel
            count={queue.length}
            label={queue.length === 1 ? "mensaje en cola" : "mensajes en cola"}
          />
        </QueueSectionTrigger>
        <QueueSectionContent>
          <QueueList className="mt-1">
            {queue.map((item) => (
              <QueueItem key={item.id}>
                <div className="flex items-center gap-2">
                  <QueueItemIndicator />
                  <QueueItemContent>
                    {item.text || `${item.files.length} adjunto(s)`}
                  </QueueItemContent>
                  <QueueItemActions>
                    <QueueItemAction
                      aria-label="Quitar de la cola"
                      onClick={() => onRemove(item.id)}
                      className="max-sm:opacity-100"
                    >
                      <XIcon className="size-3.5" />
                    </QueueItemAction>
                  </QueueItemActions>
                </div>
                {item.files.length > 0 && (
                  <QueueItemAttachment className="ml-4.5">
                    {item.files.map((file, index) => (
                      <QueueItemFile key={index}>{file.filename}</QueueItemFile>
                    ))}
                  </QueueItemAttachment>
                )}
              </QueueItem>
            ))}
          </QueueList>
        </QueueSectionContent>
      </QueueSection>
    </Queue>
  )
}
