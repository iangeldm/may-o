import {
  type ReactNode,
  createContext,
  useContext,
  useEffect,
  useState
} from "react"
import { type AuthSession, getSession, onSessionChange } from "./session"

interface SessionValue {
  session: AuthSession | null
  /** Mientras se lee la sesión guardada en el equipo. */
  loading: boolean
}

const SessionContext = createContext<SessionValue>({
  session: null,
  loading: true
})

/** La sesión (de May-O Server) para toda la app; el marco redirige con ella. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [value, setValue] = useState<SessionValue>({
    session: null,
    loading: true
  })

  useEffect(() => {
    getSession()
      .then((session) => setValue({ session, loading: false }))
      .catch(() => setValue({ session: null, loading: false }))

    return onSessionChange((session) => setValue({ session, loading: false }))
  }, [])

  return <SessionContext value={value}>{children}</SessionContext>
}

export function useSession(): SessionValue {
  return useContext(SessionContext)
}
