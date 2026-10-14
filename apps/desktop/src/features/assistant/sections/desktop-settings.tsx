"use client"

import { useEffect, useState } from "react"
import {
  CopyIcon,
  FolderOpenIcon,
  GlobeIcon,
  KeyboardIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  SparklesIcon,
  StethoscopeIcon
} from "lucide-react"
import {
  type DesktopInfo,
  type DoctorReport,
  type HotkeyName,
  WhatsNewDialog,
  getDesktop,
  openMayoBrowser,
  useDesktopSettings
} from "@/features/desktop"
import { CallOptions, MicLevel, useVoiceSetting } from "@/features/voice"
import { formatBytes } from "@/libs/format"
import { Choice, Section, Toggle } from "../components/settings-parts"
import { formatAccelerator, toAccelerator } from "../libs/hotkeys"

const BUTTON =
  "flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-muted/60 px-3 text-sm font-medium transition-colors hover:bg-muted disabled:opacity-50"

/**
 * Configuración → Escritorio (solo en la app de escritorio): el micrófono y
 * la voz, los atajos de teclado, cómo se comporta la ventana, Work, el
 * navegador de Mayo y los datos que May-O guarda en este equipo.
 */
export function DesktopSettings() {
  const [settings, update] = useDesktopSettings()
  const [info, setInfo] = useState<DesktopInfo | null>(null)
  const [echo, setEcho] = useVoiceSetting("echo")
  const [noise, setNoise] = useVoiceSetting("noise")
  const [gain, setGain] = useVoiceSetting("gain")

  useEffect(() => {
    let active = true
    void getDesktop()
      ?.getInfo()
      .then((next) => active && setInfo(next))
    return () => {
      active = false
    }
  }, [])

  if (!settings) {
    return <p className="text-sm text-muted-foreground">Cargando…</p>
  }

  return (
    <>
      <Section
        title="Micrófono y voz"
        description="El micrófono que usan el asistente, el dictado y la llamada, el idioma en que hablas y la voz con la que responde."
      >
        <CallOptions />
        <MicLevel />
        <Toggle
          label="Cancelar el eco"
          hint="Que no se oiga a sí mismo por los parlantes. Apágalo solo si usas audífonos y te corta."
          checked={echo !== "off"}
          onChange={(on) => setEcho(on ? "on" : "off")}
        />
        <Toggle
          label="Quitar el ruido de fondo"
          hint="Ventiladores, teclado, calle."
          checked={noise !== "off"}
          onChange={(on) => setNoise(on ? "on" : "off")}
        />
        <Toggle
          label="Nivelar el volumen automáticamente"
          hint="Apágalo si tu micrófono ya tiene buen nivel y sube y baja solo."
          checked={gain !== "off"}
          onChange={(on) => setGain(on ? "on" : "off")}
        />
      </Section>

      <Section
        title="Atajos de teclado"
        description="Funcionan desde cualquier app. Haz clic en Cambiar y aprieta la combinación (con Ctrl, Alt o Win, o una tecla F)."
      >
        <HotkeyField
          name="quick"
          label="Preguntar rápido"
          current={info?.hotkeys.quick}
          onChange={(accelerator) =>
            setInfo(
              (current) =>
                current && {
                  ...current,
                  hotkeys: { ...current.hotkeys, quick: accelerator }
                }
            )
          }
        />
        <HotkeyField
          name="assistant"
          label="Hablar con Mayo"
          current={info?.hotkeys.assistant}
          onChange={(accelerator) =>
            setInfo(
              (current) =>
                current && {
                  ...current,
                  hotkeys: { ...current.hotkeys, assistant: accelerator }
                }
            )
          }
        />
      </Section>

      <Section title="Ventana y arranque">
        <Toggle
          label="Al cerrar la ventana, seguir en la bandeja"
          hint="Así el atajo y «Hey Mayo» siguen funcionando. Si lo apagas, cerrar sale de May-O."
          checked={settings.closeToTray}
          onChange={(closeToTray) => update({ closeToTray })}
        />
        <Toggle
          label="Abrir May-O al iniciar sesión en Windows"
          checked={settings.openAtLogin}
          onChange={(openAtLogin) => update({ openAtLogin })}
        />
        <Toggle
          label="Empezar escondida en la bandeja"
          checked={settings.startHidden}
          disabled={!settings.openAtLogin}
          onChange={(startHidden) => update({ startHidden })}
        />
        <Toggle
          label="Modo compacto siempre encima"
          hint="La ventana pequeña (Ctrl+Shift+M) queda sobre las demás apps."
          checked={settings.compactOnTop}
          onChange={(compactOnTop) => update({ compactOnTop })}
        />
      </Section>

      <Section
        title="Work"
        description="Cómo empieza una conversación nueva de Work. En Auto el agente no pregunta por lo normal; borrar, comandos peligrosos y cerrar programas preguntan siempre."
      >
        <Choice
          label="Permisos al empezar"
          value={settings.workPermission}
          options={[
            { value: "manual", label: "Manual (pregunta)" },
            { value: "auto", label: "Auto" }
          ]}
          onChange={(workPermission) => update({ workPermission })}
        />
      </Section>

      <BrowserSection />

      <DataSection info={info} />

      <DoctorSection />
    </>
  )
}

/** Un atajo: el actual, Cambiar (graba la combinación) y volver al automático. */
function HotkeyField({
  name,
  label,
  current,
  onChange
}: {
  name: HotkeyName
  label: string
  current: string | undefined
  onChange: (accelerator: string) => void
}) {
  const [recording, setRecording] = useState(false)
  const [error, setError] = useState("")

  async function save(accelerator: string) {
    setRecording(false)
    const result = await getDesktop()?.setHotkey(name, accelerator)
    if (!result) return
    onChange(result.accelerator)
    setError(
      result.ok
        ? ""
        : `${formatAccelerator(accelerator)} ya lo usa otra app o Windows: elige otro.`
    )
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span>{label}</span>
        <span className="flex shrink-0 items-center gap-2">
          {recording ? (
            <input
              autoFocus
              readOnly
              aria-label={`Nuevo atajo para ${label}`}
              placeholder="Aprieta la combinación…"
              onBlur={() => setRecording(false)}
              onKeyDown={(event) => {
                event.preventDefault()
                if (event.key === "Escape") return setRecording(false)
                const accelerator = toAccelerator(event)
                if (accelerator) void save(accelerator)
              }}
              className="h-8 w-52 rounded-lg bg-muted px-3 text-center text-sm ring-2 ring-ring/50 outline-none"
            />
          ) : (
            <kbd className="flex h-8 items-center rounded-lg bg-muted/60 px-3 font-sans text-sm">
              {current === undefined ? "…" : formatAccelerator(current)}
            </kbd>
          )}
          <button
            type="button"
            onClick={() => {
              setError("")
              setRecording(!recording)
            }}
            className={BUTTON}
          >
            <KeyboardIcon className="size-3.5" />
            {recording ? "Cancelar" : "Cambiar"}
          </button>
          <button
            type="button"
            onClick={() => void save("")}
            title="Volver al atajo automático"
            aria-label={`Volver al atajo automático de ${label}`}
            className="grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <RotateCcwIcon className="size-3.5" />
          </button>
        </span>
      </div>
      {error && (
        <p
          role="alert"
          className="text-xs font-medium text-destructive"
        >
          {error}
        </p>
      )}
    </div>
  )
}

// Los sitios donde más se inicia sesión; cualquier otro va por la dirección.
const LOGIN_SITES = [
  { label: "Google", url: "https://accounts.google.com" },
  { label: "Microsoft", url: "https://login.live.com" },
  { label: "GitHub", url: "https://github.com/login" },
  { label: "WhatsApp", url: "https://web.whatsapp.com" }
]

/**
 * Abre el navegador de Mayo (el mismo que usa el asistente) para que la
 * persona escriba sus contraseñas ella misma: Mayo nunca las escribe.
 */
function BrowserSection() {
  const [url, setUrl] = useState("")
  const [error, setError] = useState("")
  const [opening, setOpening] = useState(false)

  async function openBrowser(target?: string) {
    setOpening(true)
    setError("")
    const result = await openMayoBrowser(target)
    setOpening(false)
    if (!result.ok) setError(result.error)
  }

  return (
    <Section
      title="Navegador de Mayo"
      description="Inicia sesión tú en las páginas que quieras que Mayo use. Las sesiones quedan solo en este equipo, en el navegador de Mayo (no en tu Chrome), y Mayo nunca escribe contraseñas."
    >
      <form
        className="flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          void openBrowser(url)
        }}
      >
        <input
          type="text"
          inputMode="url"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="Dirección (vacío: un buscador)"
          aria-label="Dirección de la página"
          className="h-8 min-w-0 flex-1 rounded-lg bg-muted/60 px-3 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
        />
        <button
          type="submit"
          disabled={opening}
          className={BUTTON}
        >
          <GlobeIcon className="size-3.5" />
          Abrir navegador
        </button>
      </form>
      <div className="flex flex-wrap gap-2">
        {LOGIN_SITES.map((site) => (
          <button
            key={site.label}
            type="button"
            disabled={opening}
            onClick={() => void openBrowser(site.url)}
            className={BUTTON}
          >
            {site.label}
          </button>
        ))}
      </div>
      {error && (
        <p
          role="alert"
          className="text-xs font-medium text-destructive"
        >
          {error}
        </p>
      )}
    </Section>
  )
}

const DOCTOR_TONE: Record<DoctorReport["checks"][number]["status"], string> = {
  ok: "text-success",
  warn: "text-warning",
  fail: "text-destructive",
  info: "text-info"
}
const DOCTOR_LABEL: Record<DoctorReport["checks"][number]["status"], string> = {
  ok: "Bien",
  warn: "Aviso",
  fail: "Falla",
  info: "Info"
}

/**
 * El `doctor`: lo mismo que la pantalla de fallo de arranque, a mano. «Copiar
 * diagnóstico» copia el texto (sin rutas personales ni tokens) para un issue.
 */
function DoctorSection() {
  const [report, setReport] = useState<DoctorReport | null>(null)
  const [running, setRunning] = useState(false)
  const [copied, setCopied] = useState(false)
  const desktop = getDesktop()

  async function run() {
    setRunning(true)
    setCopied(false)
    setReport((await desktop?.runDoctor()) ?? null)
    setRunning(false)
  }

  async function copy() {
    await desktop?.copyDoctor()
    setCopied(true)
  }

  return (
    <Section
      title="Diagnóstico"
      description="Revisa el servidor local, la conexión, la sesión, la voz, la base de Work, el micrófono y el disco."
    >
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void run()}
          disabled={running}
          className={BUTTON}
        >
          <StethoscopeIcon
            className={`size-3.5 ${running ? "motion-safe:animate-pulse" : ""}`}
          />
          {running ? "Revisando…" : "Revisar"}
        </button>
        <button
          type="button"
          onClick={() => void copy()}
          className={BUTTON}
        >
          <CopyIcon className="size-3.5" />
          Copiar diagnóstico
        </button>
        {copied && (
          <span
            role="status"
            className="text-xs text-muted-foreground"
          >
            Copiado sin rutas personales ni tokens.
          </span>
        )}
      </div>
      {report && (
        <ul className="flex flex-col gap-2 text-sm">
          {report.checks.map((check) => (
            <li
              key={check.id}
              className="flex items-baseline gap-3"
            >
              <span
                className={`w-10 shrink-0 text-xs font-semibold ${DOCTOR_TONE[check.status]}`}
              >
                {DOCTOR_LABEL[check.status]}
              </span>
              <span className="w-40 shrink-0 font-medium">{check.label}</span>
              <span className="min-w-0 text-muted-foreground">
                {check.detail}
                {check.hint && check.status !== "ok" && (
                  <span className="block text-xs text-foreground">
                    {check.hint}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}

/** Dónde guarda May-O sus cosas en este equipo, cuánto ocupan y la versión. */
function DataSection({ info }: { info: DesktopInfo | null }) {
  const [update, setUpdate] = useState("")
  const [checking, setChecking] = useState(false)
  const [notes, setNotes] = useState(false)
  const desktop = getDesktop()

  async function check() {
    setChecking(true)
    setUpdate((await desktop?.checkForUpdates()) ?? "")
    setChecking(false)
  }

  const rows = [
    {
      label: "Modelos de voz (whisper)",
      size: info?.sizes.models,
      folder: "models" as const
    },
    {
      label: "Work, «Mayo · voz» y copias para deshacer",
      size: info?.sizes.work,
      folder: "data" as const
    },
    { label: "Capturas que vio el modelo", size: info?.sizes.screens }
  ]

  return (
    <Section
      title="Datos de este equipo"
      description="Lo que May-O guarda solo aquí (nada de esto va a tu cuenta)."
    >
      <p
        className="truncate text-xs text-muted-foreground"
        title={info?.dataDir}
      >
        {info?.dataDir ?? "…"}
      </p>
      <ul className="flex flex-col gap-2 text-sm">
        {rows.map((row) => (
          <li
            key={row.label}
            className="flex items-center justify-between gap-3"
          >
            <span>{row.label}</span>
            <span className="flex shrink-0 items-center gap-2">
              <span className="text-muted-foreground tabular-nums">
                {row.size === undefined ? "…" : formatBytes(row.size)}
              </span>
              {row.folder && (
                <button
                  type="button"
                  onClick={() => desktop?.openDataFolder(row.folder)}
                  aria-label={`Abrir la carpeta de ${row.label}`}
                  className="grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <FolderOpenIcon className="size-3.5" />
                </button>
              )}
            </span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => desktop?.openDataFolder("logs")}
          className={BUTTON}
        >
          <FolderOpenIcon className="size-3.5" />
          Registros
        </button>
        <button
          type="button"
          onClick={() => void check()}
          disabled={checking}
          className={BUTTON}
        >
          <RefreshCwIcon
            className={`size-3.5 ${checking ? "motion-safe:animate-spin" : ""}`}
          />
          Buscar actualizaciones
        </button>
        <button
          type="button"
          onClick={() => setNotes(true)}
          disabled={!info}
          className={BUTTON}
        >
          <SparklesIcon className="size-3.5" />
          Novedades
        </button>
        <span className="text-xs text-muted-foreground">
          {update || (info ? `Versión ${info.version}` : "")}
        </span>
      </div>
      {info && notes && (
        <WhatsNewDialog
          range={{ from: "", to: info.version }}
          open
          onOpenChange={setNotes}
        />
      )}
    </Section>
  )
}
