"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ActivityIcon,
  ChevronRightIcon,
  FolderIcon,
  FolderOpenIcon,
  FolderPlusIcon,
  GitForkIcon,
  HistoryIcon,
  MicIcon,
  PlusIcon,
  ServerIcon,
  SquarePenIcon
} from "lucide-react"
import { SITE } from "@/config/site"
import { BrowserNavButton } from "@/features/desktop"
import { SidebarSection } from "@/features/shell"
import type { WorkList } from "../hooks/use-work-list"
import { VOICE_THREAD_ID, type WorkProject, type WorkThread } from "../types"
import { ThreadMenu, WorkProjectMenu } from "./work-menus"

const ROW =
  "flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors"
const ACTION =
  "grid size-6 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground"

interface WorkSidebarProps {
  list: WorkList
  /** La conversación abierta (o la página: "pulse", "activity"). */
  activeId?: string
  /** El proyecto de la conversación nueva que se está escribiendo. */
  activeProjectId?: string
  onNavigate: () => void
}

/**
 * El sidebar de Work: nueva conversación, la de la voz, Pulso y los proyectos
 * (cada uno una carpeta) con sus conversaciones. Todo vive en este equipo.
 */
export function WorkSidebar({
  list,
  activeId,
  activeProjectId,
  onNavigate
}: WorkSidebarProps) {
  const router = useRouter()
  const [error, setError] = useState("")
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const current = list.threads.find((thread) => thread.id === activeId)
  const projectId =
    current?.projectId ?? activeProjectId ?? list.projects[0]?.id
  const pinned = list.threads.filter(
    (thread) => thread.pinned && thread.id !== VOICE_THREAD_ID
  )

  async function addProject() {
    setError("")
    const result = await list.addProject()
    if (result?.error) return setError(result.error)
    if (result?.project) {
      onNavigate()
      router.push(newThreadHref(result.project.id))
    }
  }

  function toggle(id: string) {
    const next = new Set(collapsed)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setCollapsed(next)
  }

  return (
    <>
      <nav
        aria-label="Work"
        className="flex flex-col gap-px px-3"
      >
        <Link
          href={projectId ? newThreadHref(projectId) : SITE.routes.work}
          onClick={onNavigate}
          className={`${ROW} font-medium text-foreground hover:bg-muted`}
        >
          <SquarePenIcon className="size-4 shrink-0" />
          Nueva conversación
        </Link>
        <NavLink
          href={`${SITE.routes.work}/${VOICE_THREAD_ID}`}
          active={activeId === VOICE_THREAD_ID}
          onNavigate={onNavigate}
          icon={MicIcon}
          label="Mayo · voz"
        />
        <NavLink
          href={SITE.routes.pulse}
          active={activeId === "pulse"}
          onNavigate={onNavigate}
          icon={ActivityIcon}
          label="Pulso"
        />
        <NavLink
          href={SITE.routes.activity}
          active={activeId === "activity"}
          onNavigate={onNavigate}
          icon={HistoryIcon}
          label="Actividad"
        />
        <NavLink
          href={SITE.routes.remote}
          active={activeId === "remote"}
          onNavigate={onNavigate}
          icon={ServerIcon}
          label="Tu servidor"
        />
        <BrowserNavButton
          className={`${ROW} text-foreground/85 hover:bg-muted hover:text-foreground`}
        />
      </nav>

      <div className="mt-4 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto [mask-image:linear-gradient(to_bottom,black_calc(100%-2rem),transparent)] px-3 pb-6">
        {pinned.length > 0 && (
          <SidebarSection title="Fijadas">
            <ul className="flex flex-col gap-px">
              {pinned.map((thread) => (
                <ThreadRow
                  key={thread.id}
                  thread={thread}
                  list={list}
                  active={thread.id === activeId}
                  onNavigate={onNavigate}
                />
              ))}
            </ul>
          </SidebarSection>
        )}

        <SidebarSection
          title="Proyectos"
          actions={
            <button
              type="button"
              onClick={() => void addProject()}
              aria-label="Nuevo proyecto (elegir carpeta)"
              className={ACTION}
            >
              <PlusIcon className="size-3.5" />
            </button>
          }
        >
          {error && (
            <p
              role="alert"
              className="mb-2 rounded-lg bg-destructive/10 px-2.5 py-2 text-xs font-medium text-destructive"
            >
              {error}
            </p>
          )}
          {list.projects.length === 0 ? (
            <button
              type="button"
              onClick={() => void addProject()}
              className={`${ROW} text-muted-foreground hover:bg-muted hover:text-foreground`}
            >
              <FolderPlusIcon className="size-4 shrink-0" />
              Elegir una carpeta
            </button>
          ) : (
            <ul className="flex flex-col gap-px">
              {list.projects.map((project) => (
                <ProjectRow
                  key={project.id}
                  project={project}
                  threads={list.threads.filter(
                    (thread) =>
                      thread.projectId === project.id && !thread.pinned
                  )}
                  list={list}
                  activeId={activeId}
                  active={!current && activeProjectId === project.id}
                  expanded={!collapsed.has(project.id)}
                  onToggle={() => toggle(project.id)}
                  onNavigate={onNavigate}
                  onError={setError}
                />
              ))}
            </ul>
          )}
        </SidebarSection>
      </div>
    </>
  )
}

/** /work?project=<id>: una conversación nueva en ese proyecto. */
export function newThreadHref(projectId: string) {
  return `${SITE.routes.work}?project=${projectId}`
}

function NavLink({
  href,
  active,
  onNavigate,
  icon: Icon,
  label
}: {
  href: string
  active: boolean
  onNavigate: () => void
  icon: typeof MicIcon
  label: string
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={`${ROW} ${active ? "bg-muted font-medium text-foreground" : "text-foreground/85 hover:bg-muted hover:text-foreground"}`}
    >
      <Icon className="size-4 shrink-0" />
      {label}
    </Link>
  )
}

function ProjectRow({
  project,
  threads,
  list,
  activeId,
  active,
  expanded,
  onToggle,
  onNavigate,
  onError
}: {
  project: WorkProject
  threads: WorkThread[]
  list: WorkList
  activeId?: string
  active: boolean
  expanded: boolean
  onToggle: () => void
  onNavigate: () => void
  onError: (error: string) => void
}) {
  const Folder = expanded ? FolderOpenIcon : FolderIcon

  async function changeFolder() {
    onError("")
    onError((await list.changeProjectFolder(project.id)) ?? "")
  }

  return (
    <li>
      <div
        title={project.folder}
        className={`group flex h-8 items-center rounded-lg pr-1 transition-colors ${active ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
      >
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-label={`${expanded ? "Ocultar" : "Mostrar"} conversaciones de “${project.name}”`}
          className="relative ml-1.5 grid size-6 shrink-0 place-items-center rounded-md hover:bg-background"
        >
          <Folder className="size-4 transition-opacity group-focus-within:opacity-0 group-hover:opacity-0" />
          <ChevronRightIcon
            className={`absolute size-3.5 opacity-0 transition duration-200 ease-out group-focus-within:opacity-100 group-hover:opacity-100 ${expanded ? "rotate-90" : ""}`}
          />
        </button>
        <Link
          href={newThreadHref(project.id)}
          onClick={onNavigate}
          className="flex h-full min-w-0 flex-1 items-center pl-2 text-sm"
        >
          <span className="truncate">{project.name}</span>
        </Link>
        <div className="flex shrink-0 items-center transition-opacity focus-within:opacity-100 has-aria-expanded:opacity-100 md:opacity-0 md:group-hover:opacity-100">
          <Link
            href={newThreadHref(project.id)}
            onClick={onNavigate}
            aria-label={`Nueva conversación en “${project.name}”`}
            className={ACTION}
          >
            <PlusIcon className="size-3.5" />
          </Link>
          <WorkProjectMenu
            name={project.name}
            onRename={(name) => list.renameProject(project.id, name)}
            onChangeFolder={() => void changeFolder()}
            onDelete={() => list.removeProject(project.id)}
          />
        </div>
      </div>

      {expanded && threads.length > 0 && (
        <ul className="mt-px flex flex-col gap-px pl-5">
          {threads.map((thread) => (
            <ThreadRow
              key={thread.id}
              thread={thread}
              list={list}
              active={thread.id === activeId}
              onNavigate={onNavigate}
            />
          ))}
        </ul>
      )}
    </li>
  )
}

function ThreadRow({
  thread,
  list,
  active,
  onNavigate
}: {
  thread: WorkThread
  list: WorkList
  active: boolean
  onNavigate: () => void
}) {
  const router = useRouter()

  // Si era la abierta, se sale a una nueva.
  async function remove() {
    const error = await list.removeThread(thread.id)
    if (!error && active) router.push(SITE.routes.work)
    return error
  }

  return (
    <li className="group relative">
      <Link
        href={`${SITE.routes.work}/${thread.id}`}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={`flex items-center gap-2 rounded-lg py-1.5 pr-9 pl-2.5 text-sm transition-colors ${
          active
            ? "bg-muted font-medium text-foreground"
            : "text-muted-foreground hover:bg-muted hover:text-foreground"
        }`}
      >
        {thread.worktree && (
          <GitForkIcon
            className="size-3.5 shrink-0"
            aria-label="En un worktree"
          />
        )}
        <span className="truncate">{thread.title}</span>
      </Link>
      <div className="absolute top-1/2 right-1.5 -translate-y-1/2 transition-opacity focus-within:opacity-100 has-aria-expanded:opacity-100 md:opacity-0 md:group-hover:opacity-100">
        <ThreadMenu
          title={thread.title}
          pinned={thread.pinned}
          shareThreadId={thread.id}
          onPin={() => void list.pinThread(thread.id, !thread.pinned)}
          onRename={(title) => list.renameThread(thread.id, title)}
          onDelete={remove}
        />
      </div>
    </li>
  )
}
