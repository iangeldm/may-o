import {
  type ReactNode,
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState
} from "react"
import { useColorScheme } from "react-native"
import AsyncStorage from "@react-native-async-storage/async-storage"
import { DARK, LIGHT, type Palette } from "./tokens"

/** Sistema, Claro u Oscuro (como next-themes en la web). */
export type ThemeChoice = "system" | "light" | "dark"

const STORAGE_KEY = "may-o:theme"

interface ThemeValue {
  colors: Palette
  /** El modo que se ve ahora (Sistema se resuelve con el del equipo). */
  scheme: "light" | "dark"
  choice: ThemeChoice
  setChoice: (choice: ThemeChoice) => void
}

const ThemeContext = createContext<ThemeValue | null>(null)

/** Guarda la elección en el equipo; sin ella, sigue el modo del sistema. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme()
  const [choice, setChoiceState] = useState<ThemeChoice>("system")

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (saved === "light" || saved === "dark" || saved === "system") {
          setChoiceState(saved)
        }
      })
      .catch(() => {})
  }, [])

  const value = useMemo<ThemeValue>(() => {
    const scheme =
      choice === "system" ? (system === "dark" ? "dark" : "light") : choice
    return {
      colors: scheme === "dark" ? DARK : LIGHT,
      scheme,
      choice,
      setChoice: (next) => {
        setChoiceState(next)
        AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {})
      }
    }
  }, [choice, system])

  return <ThemeContext value={value}>{children}</ThemeContext>
}

export function useTheme(): ThemeValue {
  const theme = useContext(ThemeContext)
  if (!theme) throw new Error("useTheme va dentro de <ThemeProvider>.")
  return theme
}
