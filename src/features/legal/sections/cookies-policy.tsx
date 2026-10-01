import Link from "next/link"
import { SITE } from "@/config/site"
import { LegalDocument, type LegalSection } from "../components/legal-document"

const BRAND = SITE.brand.name

const SUMMARY = [
  `${BRAND} solo usa cookies necesarias para mantener tu sesión iniciada.`,
  "No usamos cookies de publicidad, de analítica ni de redes sociales, ni rastreamos lo que haces en otros sitios.",
  "Algunos ajustes (tema, voz, micrófono e idioma) y los modelos que descargas se guardan en tu propio navegador."
]

/** Lo que se guarda en el navegador: nombre, para qué y cuánto dura. */
const STORED = [
  {
    name: "sb-…-auth-token",
    kind: "Cookie necesaria",
    purpose:
      "Mantiene tu sesión iniciada de forma segura (la pone Supabase, nuestro proveedor de autenticación).",
    duration: "Hasta que cierres sesión o venza la sesión"
  },
  {
    name: "sb-…-auth-token-code-verifier",
    kind: "Cookie necesaria",
    purpose:
      "Comprueba que la vuelta de “Continuar con Google” viene de tu propio inicio de sesión.",
    duration: "Mientras dura el inicio de sesión con Google"
  },
  {
    name: "theme",
    kind: "Almacenamiento local",
    purpose: "Recuerda si elegiste el tema Sistema, Claro u Oscuro.",
    duration: "Hasta que lo borres"
  },
  {
    name: Object.values(SITE.voice.storageKeys).join(", "),
    kind: "Almacenamiento local",
    purpose: "Recuerda la voz, el micrófono y el idioma de la voz.",
    duration: "Hasta que lo borres"
  },
  {
    name: "Caché de WebLLM",
    kind: "Almacenamiento del navegador",
    purpose:
      "Guarda los modelos de IA que descargas para usarlos en tu navegador, sin bajarlos otra vez.",
    duration: "Hasta que los borres en Configuración → Proveedores"
  }
]

const SECTIONS: LegalSection[] = [
  {
    id: "que-son",
    title: "Qué son las cookies",
    content: (
      <p>
        Las cookies son pequeños archivos que un sitio guarda en tu navegador.
        El almacenamiento local cumple una función parecida para guardar ajustes
        en tu propio equipo. {BRAND} usa los dos solo para lo necesario: que
        puedas iniciar sesión y que tus ajustes se mantengan.
      </p>
    )
  },
  {
    id: "cuales",
    title: "Qué guardamos en tu navegador",
    content: (
      <div className="-mx-1 overflow-x-auto">
        <table className="w-full min-w-[36rem] text-left text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr>
              <th className="px-1 py-2 font-medium">Nombre</th>
              <th className="px-1 py-2 font-medium">Tipo</th>
              <th className="px-1 py-2 font-medium">Para qué</th>
              <th className="px-1 py-2 font-medium">Duración</th>
            </tr>
          </thead>
          <tbody>
            {STORED.map((item) => (
              <tr
                key={item.name}
                className="border-t border-border align-top"
              >
                <td className="px-1 py-3 font-mono text-xs break-all">
                  {item.name}
                </td>
                <td className="px-1 py-3 text-muted-foreground">{item.kind}</td>
                <td className="px-1 py-3">{item.purpose}</td>
                <td className="px-1 py-3 text-muted-foreground">
                  {item.duration}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  },
  {
    id: "terceros",
    title: "Cookies de terceros",
    content: (
      <p>
        No ponemos cookies de publicidad, de analítica ni de redes sociales. Si
        inicias sesión con Google, o en un servicio que conectas (Notion,
        Canva…), esos sitios pueden poner sus propias cookies en sus páginas,
        según sus políticas. {BRAND} no las lee.
      </p>
    )
  },
  {
    id: "control",
    title: "Cómo controlarlas",
    content: (
      <>
        <p>
          Como solo usamos cookies necesarias, no hace falta pedirte permiso
          para ponerlas. Igual puedes borrarlas o bloquearlas desde la
          configuración de tu navegador. Si bloqueas las de sesión, no podrás
          iniciar sesión.
        </p>
        <p>
          Lo que haces con tus datos personales se rige por la{" "}
          <Link href={SITE.routes.legal.privacy}>
            Política de tratamiento de datos personales
          </Link>
          . Si algún día agregamos otro tipo de cookie, actualizaremos esta
          política y, si hace falta, te pediremos permiso antes.
        </p>
      </>
    )
  }
]

/** Política de cookies y almacenamiento en el navegador. */
export function CookiesPolicy() {
  return (
    <LegalDocument
      title="Política de cookies"
      summary={SUMMARY}
      sections={SECTIONS}
      current={SITE.routes.legal.cookies}
    />
  )
}
