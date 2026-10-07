import {
  type ReactNode,
  createContext,
  useContext,
  useEffect,
  useState
} from "react"
import type { Session } from "@supabase/supabase-js"
import { supabase } from "./client"

interface SessionValue {
  session: Session | null
  /** Mientras se lee la sesión guardada en el equipo. */
  loading: boolean
}

const SessionContext = createContext<SessionValue>({
  session: null,
  loading: true
})

/** La sesión de Supabase para toda la app (el `proxy.ts` de la web la usa igual). */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [value, setValue] = useState<SessionValue>({
    session: null,
    loading: true
  })

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => setValue({ session: data.session, loading: false }))
      .catch(() => setValue({ session: null, loading: false }))

    const { data } = supabase.auth.onAuthStateChange((_event, session) =>
      setValue({ session, loading: false })
    )
    return () => data.subscription.unsubscribe()
  }, [])

  return <SessionContext value={value}>{children}</SessionContext>
}

export function useSession(): SessionValue {
  return useContext(SessionContext)
}
