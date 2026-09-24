"use client"

import { useState } from "react"
import {
  type DraftServer,
  type DraftSkill,
  type PluginDraft,
  draftToYaml,
  emptyServer,
  emptySkill,
  slugify,
  yamlToDraft
} from "../libs/draft"
import { parseManifest } from "../libs/manifest"

export type EditorMode = "form" | "code"

/**
 * El estado del editor de plugins: el borrador del formulario y el YAML de la
 * pestaña "Código", siempre en sincronía. Al escribir el nombre de un plugin
 * nuevo se propone su slug (hasta que se edite a mano). `validation` es el
 * resultado de validar lo que hay en pantalla.
 */
export function usePluginDraft(
  initial: PluginDraft,
  isNew: boolean,
  initialMode: EditorMode = "form"
) {
  const [draft, setDraft] = useState(initial)
  const [mode, setMode] = useState<EditorMode>(initialMode)
  const [code, setCode] = useState(() => draftToYaml(initial))
  const [codeError, setCodeError] = useState("")
  const [slugTouched, setSlugTouched] = useState(!isNew)

  const text = mode === "code" ? code : draftToYaml(draft)
  const validation = codeError ? { errors: [codeError] } : parseManifest(text)

  function setField<K extends keyof PluginDraft>(
    key: K,
    value: PluginDraft[K]
  ) {
    if (key === "slug") setSlugTouched(true)
    setDraft((current) => {
      const next = { ...current, [key]: value }
      if (key === "name" && !slugTouched) next.slug = slugify(String(value))
      return next
    })
  }

  function updateSkill(key: string, patch: Partial<DraftSkill>) {
    setDraft((current) => ({
      ...current,
      skills: current.skills.map((skill) =>
        skill.key === key ? { ...skill, ...patch } : skill
      )
    }))
  }

  function updateServer(key: string, patch: Partial<DraftServer>) {
    setDraft((current) => ({
      ...current,
      mcp: current.mcp.map((server) =>
        server.key === key ? { ...server, ...patch } : server
      )
    }))
  }

  function addSkill() {
    setDraft((current) => ({
      ...current,
      skills: [...current.skills, emptySkill()]
    }))
  }

  function addServer() {
    setDraft((current) => ({
      ...current,
      mcp: [...current.mcp, emptyServer()]
    }))
  }

  function removeSkill(key: string) {
    setDraft((current) => ({
      ...current,
      skills: current.skills.filter((skill) => skill.key !== key)
    }))
  }

  function removeServer(key: string) {
    setDraft((current) => ({
      ...current,
      mcp: current.mcp.filter((server) => server.key !== key)
    }))
  }

  /** Escribir en "Código" actualiza también el formulario si el YAML se lee. */
  function changeCode(value: string) {
    setCode(value)
    const result = yamlToDraft(value, draft)
    if ("error" in result) return setCodeError(result.error)
    setCodeError("")
    setDraft(result.draft)
    setSlugTouched(true)
  }

  /** Cambia de pestaña. Del código al formulario solo si el YAML se lee. */
  function switchMode(next: EditorMode) {
    if (next === mode) return
    if (next === "code") {
      setCode(draftToYaml(draft))
      setCodeError("")
    } else if (codeError) {
      return
    }
    setMode(next)
  }

  /** La clave privada de cada servidor (por nombre), para guardar. */
  function secrets(): Record<string, string> {
    return Object.fromEntries(
      draft.mcp.map((server) => [server.name, server.secret])
    )
  }

  return {
    draft,
    mode,
    code,
    codeError,
    text,
    validation,
    setField,
    updateSkill,
    updateServer,
    addSkill,
    addServer,
    removeSkill,
    removeServer,
    changeCode,
    switchMode,
    secrets
  }
}

/** Lo que devuelve `usePluginDraft` (lo reciben las piezas del editor). */
export type PluginDraftState = ReturnType<typeof usePluginDraft>
