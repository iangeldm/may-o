import {
  applyWorktree,
  createWorktree,
  defaultWorktreeRoot,
  isGitRepo,
  removeWorktree,
  worktreeChanges
} from "@may-o/agent"
import "server-only"
import type { WorkThread, WorkWorktree, WorktreeChanges } from "../types"
import {
  getProject,
  getThread,
  isValidId,
  updateThread,
  workStore
} from "./local-store"

/*
 * Git worktrees por conversación: al empezarla se puede pedir que el agente
 * trabaje en una carpeta aparte (~/.mayo/worktrees/…, rama `mayo/<nombre>`)
 * en vez de la del proyecto. El agente, la terminal, la revisión y deshacer
 * usan esa carpeta; al terminar, sus cambios se traen al proyecto o se quita.
 */

/** La carpeta donde trabaja una conversación: su worktree o la del proyecto. */
export async function threadFolder(
  userId: string,
  threadId: string
): Promise<string | null> {
  const thread = await getThread(userId, threadId)
  if (!thread?.projectId) return null
  if (thread.worktree) return thread.worktree.folder
  return (await getProject(userId, thread.projectId))?.folder ?? null
}

/**
 * La carpeta de un proyecto vista desde una conversación: la de su worktree
 * si la conversación es de ese proyecto y tiene uno; si no, la del proyecto.
 */
export async function placeFolder(
  userId: string,
  projectId: string,
  threadId: string | null
): Promise<string | null> {
  if (!isValidId(projectId)) return null
  if (threadId && isValidId(threadId)) {
    const thread = await getThread(userId, threadId)
    if (thread?.projectId === projectId && thread.worktree) {
      return thread.worktree.folder
    }
  }
  return (await getProject(userId, projectId))?.folder ?? null
}

/** Crea el worktree de una conversación nueva desde el HEAD del proyecto. */
export async function startWorktree(
  userId: string,
  thread: WorkThread,
  repo: string
): Promise<WorkWorktree> {
  if (!isGitRepo(repo)) {
    throw new Error("La carpeta del proyecto no es un repo de git.")
  }
  const worktree = await createWorktree({
    repo,
    // MAYO_WORKTREES: las pruebas los dejan en su carpeta temporal.
    root: process.env.MAYO_WORKTREES || defaultWorktreeRoot(),
    // Sin el comando del principio (/code, /init…): no dice de qué trata.
    name: thread.title.replace(/^\/\S+\s*/, "")
  })
  await updateThread(userId, thread.id, { worktree })
  return worktree
}

/** Lo que traería el worktree de la conversación (`null`: no tiene). */
export async function readWorktree(
  userId: string,
  threadId: string
): Promise<{ worktree: WorkWorktree; changes: WorktreeChanges } | null> {
  const thread = await getThread(userId, threadId)
  if (!thread?.worktree) return null
  const changes = await worktreeChanges(thread.worktree).catch(() => ({
    files: [],
    commits: 0
  }))
  return { worktree: thread.worktree, changes }
}

/** Trae los cambios del worktree a la carpeta del proyecto (sin commit). */
export async function bringWorktree(
  userId: string,
  threadId: string
): Promise<{ files: string[] }> {
  const thread = await getThread(userId, threadId)
  if (!thread?.worktree) throw new Error("Esta conversación no tiene worktree.")
  return applyWorktree(thread.worktree)
}

/**
 * Quita el worktree de la conversación (y de sus bifurcaciones, que usan el
 * mismo): desde ahí el agente trabaja en la carpeta del proyecto. Se borra
 * con sus cambios sin commit; la rama se queda si tiene commits.
 */
export async function dropWorktree(
  userId: string,
  threadId: string
): Promise<{ branchKept: boolean; branch: string }> {
  const thread = await getThread(userId, threadId)
  if (!thread?.worktree) throw new Error("Esta conversación no tiene worktree.")
  const { worktree } = thread
  const result = await removeWorktree(worktree, { force: true })
  for (const item of sharing(userId, worktree.folder)) {
    await updateThread(userId, item.id, { worktree: null })
  }
  return { branchKept: result.branchKept, branch: worktree.branch }
}

/**
 * Tras borrar conversaciones: quita los worktrees que ya nadie usa, solo si
 * no tienen cambios sin commit (lo sin guardar nunca se pierde por borrar
 * una conversación; queda la carpeta y la rama).
 */
export async function releaseWorktrees(
  userId: string,
  worktrees: WorkWorktree[]
) {
  const seen = new Set<string>()
  for (const worktree of worktrees) {
    if (seen.has(worktree.folder)) continue
    seen.add(worktree.folder)
    if (sharing(userId, worktree.folder).length > 0) continue
    await removeWorktree(worktree).catch(() => undefined)
  }
}

/** Las conversaciones que trabajan en ese worktree. */
function sharing(userId: string, folder: string) {
  return workStore(userId)
    .threads()
    .filter((thread) => thread.worktree?.folder === folder)
}
