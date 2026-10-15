"use client"

import { useCallback, useState } from "react"
import { useRouter } from "next/navigation"
import { SITE } from "@/config/site"
import {
  type ChatMessage,
  Conversation,
  type ConversationSpace,
  type PermissionMode
} from "@/features/chat"
import { useFrame } from "@/features/shell"
import { useActionData } from "@/hooks/use-action-data"
import type { Effort } from "@/libs/ai/efforts"
import { forkWorkThread } from "../actions/fork-work-thread"
import { getWorkCommands } from "../actions/get-work-commands"
import { previewWorkRewind } from "../actions/preview-work-rewind"
import { rewindWorkThread } from "../actions/rewind-work-thread"
import { setWorkPermission } from "../actions/set-work-permission"
import { ProjectPicker } from "../components/project-picker"
import { WorkHeader } from "../components/work-header"
import { newThreadHref } from "../components/work-sidebar"
import { WorkStatusBar } from "../components/work-status-bar"
import { useTerminalPanel } from "../hooks/use-terminals"
import { useWorkListContext } from "../hooks/use-work-list"
import { VOICE_THREAD_ID } from "../types"
import { ReviewPanel } from "./review-panel"
import { TerminalPanel } from "./terminal-panel"

interface WorkConversationProps {
  threadId: string
  /** Guardada: sus mensajes; nueva: ninguno. */
  initialMessages: ChatMessage[]
  permissionMode: PermissionMode
  /** El proyecto (en una nueva, el elegido; `null` en la de la voz). */
  projectId: string | null
  defaultModel: string
  defaultEffort: Effort
  hasProvider: boolean
}

const WORK_SUGGESTIONS = [
  "Explícame qué hay en esta carpeta",
  "Crea un proyecto Node con un hola mundo y córrelo",
  "Busca los archivos más pesados",
  "¿Cuánta RAM y disco libre tengo?"
]

// Los comandos "/" del agente (los entiende /api/work por el texto).
const WORK_COMMANDS = [
  { command: "code", description: "Perfil código: programar en esta carpeta" },
  {
    command: "assistant",
    description: "Perfil asistente: tareas del día a día"
  },
  {
    command: "study",
    description: "Perfil estudio: resúmenes, tarjetas y quizzes"
  },
  {
    command: "init",
    description: "Explorar el proyecto y escribir su AGENTS.md"
  },
  {
    command: "compact",
    description: "Resumir la conversación para liberar espacio"
  }
]

const VOICE_SUGGESTIONS = [
  "¿Qué tengo abierto en la pantalla?",
  "Abre Spotify y pon música",
  "¿Cómo está la batería y la memoria?",
  "Recuérdame en 10 minutos tomar agua"
]

/**
 * Una conversación de Work (o la de la voz): la del chat, pero responde
 * /api/work, se guarda en el equipo y arriba lleva el proyecto y Deshacer.
 */
export function WorkConversation({
  threadId,
  initialMessages,
  permissionMode,
  projectId,
  defaultModel,
  defaultEffort,
  hasProvider
}: WorkConversationProps) {
  const router = useRouter()
  const frame = useFrame()
  const list = useWorkListContext()
  const [modelId, setModelId] = useState(defaultModel)
  const [effort, setEffort] = useState<Effort>(defaultEffort)
  const [started, setStarted] = useState(initialMessages.length > 0)
  // «Borrar conversación» (voz): la conversación vuelve a empezar vacía.
  const [cleared, setCleared] = useState(0)
  const voice = threadId === VOICE_THREAD_ID
  // Los de .mayo/commands/ del proyecto y los personales.
  const loadCommands = useCallback(
    () => getWorkCommands(voice ? null : projectId),
    [voice, projectId]
  )
  const custom = useActionData(loadCommands).data ?? []
  const project = list.projects.find((item) => item.id === projectId) ?? null
  const [reviewOpen, setReviewOpen] = useState(false)
  const terminal = useTerminalPanel(voice ? null : (project?.folder ?? null))
  const title =
    list.threads.find((item) => item.id === threadId)?.title ??
    (voice ? "Mayo · voz" : "")

  async function addProject() {
    const result = await list.addProject()
    if (result?.project) router.replace(newThreadHref(result.project.id))
  }

  const space: ConversationSpace = {
    api: SITE.routes.api.work,
    path: SITE.routes.work,
    // La de la voz lleva las instrucciones del escritorio; una nueva, su proyecto.
    body: voice ? { desktop: true } : { projectId },
    header: (info) => (
      <WorkHeader
        threadId={threadId}
        project={project}
        title={title}
        started={started}
        info={info}
        onOpenSidebar={frame.openSidebar}
        review={
          project
            ? { open: reviewOpen, onToggle: () => setReviewOpen((v) => !v) }
            : undefined
        }
        terminal={
          terminal.available
            ? { open: terminal.open, onToggle: () => terminal.toggle() }
            : undefined
        }
        onCleared={
          voice
            ? () => {
                setCleared((count) => count + 1)
                setStarted(false)
                router.refresh()
              }
            : undefined
        }
        projectPicker={
          !started &&
          project && (
            <ProjectPicker
              projects={list.projects}
              value={project}
              onChange={(id) => router.replace(newThreadHref(id))}
              onAdd={() => void addProject()}
            />
          )
        }
      />
    ),
    composerTop: project
      ? ({ busy }) => (
          <WorkStatusBar
            project={project}
            busy={busy}
            onReview={() => setReviewOpen(true)}
          />
        )
      : undefined,
    savePermissionMode: (mode) => setWorkPermission(threadId, mode),
    steer: SITE.routes.api.workSteer,
    commands: [...WORK_COMMANDS, ...custom],
    side:
      reviewOpen && project
        ? ({ busy }) => (
            <ReviewPanel
              projectId={project.id}
              busy={busy}
              onClose={() => setReviewOpen(false)}
            />
          )
        : undefined,
    // La de la voz no vuelve archivos ni se bifurca (no tiene proyecto).
    rewind:
      started && project
        ? {
            preview: (messageId) => previewWorkRewind(threadId, messageId),
            apply: (messageId, withFiles) =>
              rewindWorkThread(threadId, messageId, withFiles)
          }
        : undefined,
    fork:
      started && project
        ? async (messageId) => {
            const result = await forkWorkThread(threadId, messageId)
            if ("error" in result) return { error: result.error }
            // La página nueva trae la lista de conversaciones al día.
            router.push(`${SITE.routes.work}/${result.id}`)
            return {}
          }
        : undefined,
    bottom:
      terminal.open && project ? (
        <TerminalPanel
          folder={project.folder}
          onHide={() => terminal.toggle(false)}
        />
      ) : undefined,
    planMode: !voice,
    onFinished: (id, fallback) => {
      setStarted(true)
      list.moveToTop(id, fallback, projectId)
    },
    showTitle: list.showTitle,
    empty: voice
      ? {
          title: "Lo que le pides a Mayo",
          detail:
            "Aquí queda todo lo que le dices con «Hey Mayo», solo en este equipo. También puedes escribirle.",
          suggestions: VOICE_SUGGESTIONS
        }
      : {
          title: project ? `¿Qué hacemos en ${project.name}?` : "Work",
          detail: project
            ? `El agente trabaja en ${project.folder}: ahí crea y edita sin preguntar; borrar, los comandos y lo de afuera piden permiso. Todo queda solo en este equipo.`
            : "Elige un proyecto.",
          suggestions: WORK_SUGGESTIONS
        }
  }

  return (
    <Conversation
      key={`${threadId}-${cleared}`}
      chatId={threadId}
      frame={frame}
      project={null}
      initialMessages={cleared ? [] : initialMessages}
      initialStart={null}
      modelId={modelId}
      onModelChange={setModelId}
      effort={effort}
      onEffortChange={setEffort}
      hasProvider={hasProvider}
      onNewChat={() =>
        router.push(projectId ? newThreadHref(projectId) : SITE.routes.work)
      }
      initialPermissionMode={permissionMode}
      space={space}
    />
  )
}
