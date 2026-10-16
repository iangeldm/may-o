import { type BrowserWindow, app } from "electron"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { routineTriggersSchema } from "../src/features/assistant/libs/voice-modes"
import type { DesktopSettings } from "../src/features/desktop/types"
import { WHISPER_MODELS } from "./whisper"

/*
 * Los ajustes que son de este computador (no de la cuenta): el asistente de
 * voz, el modelo de whisper, arrancar con el sistema… Viven en
 * <userData>/desktop.json y se avisan a las ventanas ("settings") al cambiar.
 */

const DEFAULTS: DesktopSettings = {
  trayHint: false,
  wakeWord: false,
  wakeSensitivity: 0.5,
  wakeModel: true,
  whisperModel: "small-q5_1",
  whisperGpu: false,
  openAtLogin: false,
  briefing: false,
  briefingHour: 6,
  briefingDay: "",
  assistantWorkspace: "",
  assistantModel: "",
  quickHotkey: "",
  assistantHotkey: "",
  closeToTray: true,
  startHidden: true,
  compactOnTop: true,
  hud: true,
  hudPosition: "bottom",
  earcons: true,
  listenSeconds: 6,
  followUpSeconds: 8,
  workPermission: "manual",
  vocabulary: "",
  auxModel: "",
  subagentModel: "",
  fallbackModel: "",
  routineTriggers: {},
  routineTriggerDays: {},
  visionModel: "",
  imageModel: "",
  maxSteps: 200,
  smartReview: false,
  jobs: true,
  lastSeenVersion: ""
}

// Sube cuando un ajuste guardado se cambia al leerlo (ver `read`).
const VERSION = 2

// Lo que la página puede cambiar (el resto lo maneja el proceso principal).
const PAGE_KEYS = [
  "wakeWord",
  "wakeSensitivity",
  "wakeModel",
  "whisperModel",
  "whisperGpu",
  "openAtLogin",
  "briefing",
  "briefingHour",
  "assistantWorkspace",
  "assistantModel",
  "closeToTray",
  "startHidden",
  "compactOnTop",
  "hud",
  "hudPosition",
  "earcons",
  "listenSeconds",
  "followUpSeconds",
  "workPermission",
  "vocabulary",
  "auxModel",
  "subagentModel",
  "fallbackModel",
  "visionModel",
  "imageModel",
  "routineTriggers",
  "maxSteps",
  "smartReview",
  "jobs"
] as const

export interface SettingsStore {
  get: () => DesktopSettings
  set: (patch: Partial<DesktopSettings>) => DesktopSettings
  /** Valida lo que manda la página y guarda solo lo permitido. */
  setFromPage: (patch: unknown) => DesktopSettings
  onChange: (callback: (settings: DesktopSettings) => void) => void
}

export function createSettings(windows: () => BrowserWindow[]): SettingsStore {
  const file = path.join(app.getPath("userData"), "desktop.json")
  let settings = read(file)
  const listeners: ((settings: DesktopSettings) => void)[] = []

  function set(patch: Partial<DesktopSettings>) {
    settings = { ...settings, ...patch }
    writeFileSync(file, JSON.stringify(settings, null, 2))
    for (const listener of listeners) listener(settings)
    for (const window of windows()) {
      if (!window.isDestroyed()) window.webContents.send("settings", settings)
    }
    return settings
  }

  return {
    get: () => settings,
    set,
    setFromPage(patch) {
      if (!patch || typeof patch !== "object") return settings
      const clean: Partial<DesktopSettings> = {}
      for (const key of PAGE_KEYS) {
        const value = (patch as Record<string, unknown>)[key]
        if (value === undefined) continue
        if (isValid(key, value)) Object.assign(clean, { [key]: value })
      }
      return set(clean)
    },
    onChange: (callback) => listeners.push(callback)
  }
}

function isValid(key: (typeof PAGE_KEYS)[number], value: unknown) {
  switch (key) {
    case "wakeSensitivity":
      return typeof value === "number" && value >= 0 && value <= 1
    case "assistantWorkspace":
      return typeof value === "string" && value.length <= 1000
    case "vocabulary":
      return typeof value === "string" && value.length <= 2000
    case "assistantModel":
    case "auxModel":
    case "subagentModel":
    case "fallbackModel":
    case "visionModel":
    case "imageModel":
      return typeof value === "string" && value.length <= 300
    case "routineTriggers":
      return (
        routineTriggersSchema.safeParse(value).success &&
        Object.keys(value as object).length <= 50
      )
    case "hudPosition":
      return value === "bottom" || value === "top"
    case "workPermission":
      return value === "manual" || value === "auto"
    case "maxSteps":
      return (
        Number.isInteger(value) && Number(value) >= 10 && Number(value) <= 1000
      )
    case "listenSeconds":
      return (
        Number.isInteger(value) && Number(value) >= 3 && Number(value) <= 20
      )
    case "followUpSeconds":
      return (
        Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 30
      )
    case "briefingHour":
      return (
        Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 23
      )
    case "whisperModel":
      return typeof value === "string" && value in WHISPER_MODELS
    default:
      return typeof value === "boolean"
  }
}

function read(file: string): DesktopSettings {
  if (!existsSync(file)) return { ...DEFAULTS }
  try {
    const saved = JSON.parse(readFileSync(file, "utf8")) as Partial<
      DesktopSettings & { version: number }
    >
    // v2: los pedidos se entienden con "small" (base se equivocaba mucho en español).
    if (!saved.version && saved.whisperModel === "base-q5_1") {
      saved.whisperModel = "small-q5_1"
    }
    return { ...DEFAULTS, ...saved, version: VERSION } as DesktopSettings
  } catch {
    return { ...DEFAULTS }
  }
}
