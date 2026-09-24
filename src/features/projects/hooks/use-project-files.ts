"use client"

import { useEffect, useState } from "react"
import { deleteProjectFile } from "../actions/delete-project-file"
import { getProjectFiles } from "../actions/get-project-files"
import { uploadProjectFile } from "../actions/upload-project-file"
import type { ProjectFile } from "../types"

// Cada cuánto se pregunta por los documentos que se están leyendo.
const POLL_MS = 2000

/**
 * Los documentos del proyecto: sube uno por uno, borra y, mientras alguno
 * se está leyendo, vuelve a preguntar su estado. Toma la lista nueva del
 * servidor sin `useEffect` (patrón de la prop anterior guardada).
 */
export function useProjectFiles(
  projectId: string,
  initialFiles: ProjectFile[]
) {
  const [files, setFiles] = useState(initialFiles)
  const [lastInitialFiles, setLastInitialFiles] = useState(initialFiles)
  const [uploading, setUploading] = useState<string[]>([])
  const [errors, setErrors] = useState<string[]>([])
  if (initialFiles !== lastInitialFiles) {
    setLastInitialFiles(initialFiles)
    setFiles(initialFiles)
  }

  const reading = files.some((file) => file.status === "processing")

  useEffect(() => {
    if (!reading) return
    const timer = setInterval(async () => {
      setFiles(await getProjectFiles(projectId))
    }, POLL_MS)
    return () => clearInterval(timer)
  }, [projectId, reading])

  async function upload(selected: File[]) {
    setErrors([])
    for (const file of selected) {
      setUploading((current) => [...current, file.name])
      const formData = new FormData()
      formData.set("file", file)
      const { error } = await uploadProjectFile(projectId, formData)
      if (error) setErrors((current) => [...current, error])
      setUploading((current) => current.filter((name) => name !== file.name))
    }
    setFiles(await getProjectFiles(projectId))
  }

  async function remove(fileId: string) {
    const { error } = await deleteProjectFile(fileId)
    if (error) return setErrors([error])
    setFiles((current) => current.filter((file) => file.id !== fileId))
  }

  return { files, uploading, errors, upload, remove }
}
