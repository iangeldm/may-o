import { createContext, useContext } from "react"

/*
 * Los colores de la TUI. El tema por defecto es el de May-O: fondo negro,
 * grises para lo secundario, blanco para lo importante (la respuesta) y el
 * azul del orbe (`--color-orb`, #5b7ff5 en DESIGN.md) como acento. Los demás
 * son paletas conocidas de editor. Los colores de estado solo para estados
 * (error, aviso, listo, info). La conversación manda; el resto se retira.
 */

export interface Theme {
  dark: boolean
  /** El fondo de toda la pantalla. */
  bg: string
  /** El texto. */
  fg: string
  /** Lo secundario (pistas, metadatos). */
  muted: string
  /** Lo que casi no se ve (separadores, lo que ya pasó). */
  faint: string
  /** El fondo de lo que sobresale: composer, diálogos. */
  surface: string
  /** La fila elegida de una lista. */
  selected: string
  /** El acento: la marca, lo vivo (el azul del orbe en el tema de May-O). */
  accent: string
  alarm: string
  warning: string
  success: string
  info: string
}

export interface ThemeInfo {
  id: string
  name: string
  theme: Theme
}

const MAYO: Theme = {
  dark: true,
  bg: "#000000",
  fg: "#f5f5f5",
  muted: "#a3a3a3",
  faint: "#5c5c5c",
  surface: "#0b0d14",
  selected: "#18213d",
  accent: "#5b7ff5",
  alarm: "#ff8a80",
  warning: "#f3c057",
  success: "#6fd39a",
  info: "#8ab4ff"
}

const LIGHT: Theme = {
  dark: false,
  bg: "#ffffff",
  fg: "#0a0a0a",
  muted: "#5c5c5c",
  faint: "#a3a3a3",
  surface: "#f6f6f6",
  selected: "#e2e2e2",
  accent: "#2f54d6",
  alarm: "#c42b1c",
  warning: "#9a5b00",
  success: "#17803d",
  info: "#1f5fd1"
}

const TOKYO_NIGHT: Theme = {
  dark: true,
  bg: "#1a1b26",
  fg: "#c0caf5",
  muted: "#a9b1d6",
  faint: "#565f89",
  surface: "#16161e",
  selected: "#283457",
  accent: "#7aa2f7",
  alarm: "#f7768e",
  warning: "#e0af68",
  success: "#9ece6a",
  info: "#7dcfff"
}

const ONE_DARK: Theme = {
  dark: true,
  bg: "#282c34",
  fg: "#abb2bf",
  muted: "#9da5b4",
  faint: "#5c6370",
  surface: "#21252b",
  selected: "#3e4451",
  accent: "#61afef",
  alarm: "#e06c75",
  warning: "#e5c07b",
  success: "#98c379",
  info: "#56b6c2"
}

const DRACULA: Theme = {
  dark: true,
  bg: "#282a36",
  fg: "#f8f8f2",
  muted: "#b6b8c8",
  faint: "#6272a4",
  surface: "#21222c",
  selected: "#44475a",
  accent: "#bd93f9",
  alarm: "#ff5555",
  warning: "#f1fa8c",
  success: "#50fa7b",
  info: "#8be9fd"
}

const CATPPUCCIN: Theme = {
  dark: true,
  bg: "#1e1e2e",
  fg: "#cdd6f4",
  muted: "#a6adc8",
  faint: "#6c7086",
  surface: "#181825",
  selected: "#313244",
  accent: "#89b4fa",
  alarm: "#f38ba8",
  warning: "#f9e2af",
  success: "#a6e3a1",
  info: "#74c7ec"
}

const GRUVBOX: Theme = {
  dark: true,
  bg: "#282828",
  fg: "#ebdbb2",
  muted: "#a89984",
  faint: "#665c54",
  surface: "#1d2021",
  selected: "#3c3836",
  accent: "#83a598",
  alarm: "#fb4934",
  warning: "#fabd2f",
  success: "#b8bb26",
  info: "#8ec07c"
}

const NORD: Theme = {
  dark: true,
  bg: "#2e3440",
  fg: "#eceff4",
  muted: "#d8dee9",
  faint: "#616e88",
  surface: "#272c36",
  selected: "#3b4252",
  accent: "#88c0d0",
  alarm: "#bf616a",
  warning: "#ebcb8b",
  success: "#a3be8c",
  info: "#81a1c1"
}

const GITHUB_DARK: Theme = {
  dark: true,
  bg: "#0d1117",
  fg: "#e6edf3",
  muted: "#8b949e",
  faint: "#484f58",
  surface: "#161b22",
  selected: "#21262d",
  accent: "#58a6ff",
  alarm: "#ff7b72",
  warning: "#d29922",
  success: "#3fb950",
  info: "#79c0ff"
}

const SOLARIZED_DARK: Theme = {
  dark: true,
  bg: "#002b36",
  fg: "#93a1a1",
  muted: "#839496",
  faint: "#586e75",
  surface: "#073642",
  selected: "#0e4a5a",
  accent: "#268bd2",
  alarm: "#dc322f",
  warning: "#b58900",
  success: "#859900",
  info: "#2aa198"
}

/** Todos los temas, en el orden en que salen en /theme (el primero es el de siempre). */
export const THEMES: ThemeInfo[] = [
  { id: "mayo", name: "May-O", theme: MAYO },
  { id: "tokyo-night", name: "Tokyo Night", theme: TOKYO_NIGHT },
  { id: "one-dark", name: "One Dark", theme: ONE_DARK },
  { id: "dracula", name: "Dracula", theme: DRACULA },
  { id: "catppuccin", name: "Catppuccin Mocha", theme: CATPPUCCIN },
  { id: "gruvbox", name: "Gruvbox Dark", theme: GRUVBOX },
  { id: "nord", name: "Nord", theme: NORD },
  { id: "github-dark", name: "GitHub Dark", theme: GITHUB_DARK },
  { id: "solarized-dark", name: "Solarized Dark", theme: SOLARIZED_DARK },
  { id: "light", name: "Claro", theme: LIGHT }
]

/** Nombres que se aceptan además de los ids (config y /theme de antes). */
const ALIASES: Record<string, string> = {
  dark: "mayo",
  oscuro: "mayo",
  claro: "light",
  tokyo: "tokyo-night",
  tokyonight: "tokyo-night",
  onedark: "one-dark",
  "one dark": "one-dark",
  github: "github-dark",
  solarized: "solarized-dark",
  gruvbox: "gruvbox",
  catppuccin: "catppuccin",
  "may-o": "mayo"
}

/** El id canónico de lo que escribió la persona, o `null` si no existe. */
export function themeId(choice: string | undefined): string | null {
  if (!choice) return null
  const key = choice.trim().toLowerCase()
  if (key === "auto") return "auto"
  const id = ALIASES[key] ?? key
  return THEMES.some((item) => item.id === id) ? id : null
}

/**
 * El tema elegido con /theme. `auto` (o algo desconocido): el de May-O, salvo
 * que la terminal diga que su fondo es claro (`COLORFGBG`, que ponen muchas).
 */
export function pickTheme(choice: string | undefined = "auto"): Theme {
  const id = themeId(choice) ?? "auto"
  const found = THEMES.find((item) => item.id === id)
  if (found) return found.theme
  const background = Number(process.env.COLORFGBG?.split(";").pop())
  if (Number.isFinite(background) && (background === 7 || background >= 9))
    return LIGHT
  return MAYO
}

export const ThemeContext = createContext<Theme>(MAYO)
export const useTheme = () => useContext(ThemeContext)

/** El color del modo de permisos (manual no se marca). */
export function modeColor(theme: Theme, mode: string): string | undefined {
  return mode === "auto"
    ? theme.warning
    : mode === "plan"
      ? theme.info
      : undefined
}

export const MODE_LABEL: Record<string, string> = {
  manual: "Manual",
  auto: "Automático",
  plan: "Plan"
}

export const PROFILE_LABEL: Record<string, string> = {
  codigo: "Código",
  asistente: "Asistente",
  estudio: "Estudio",
  plan: "Plan"
}
