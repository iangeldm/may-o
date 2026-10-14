import Link from "next/link"
import { SITE } from "@/config/site"
import { LegalDocument, type LegalSection } from "../components/legal-document"

const BRAND = SITE.brand.name
const EMAIL = SITE.contact.email

const SUMMARY = [
  `${BRAND} es un asistente de IA en fase experimental: gratis con modelos gratuitos, o con tus propias claves de proveedores de IA.`,
  "Lo que la IA responde puede estar equivocado: revisa la información importante antes de usarla.",
  "Lo que escribes y creas es tuyo. Tú respondes por cómo usas el servicio y por los costos de tus propias claves.",
  `Debes tener al menos ${SITE.legal.minAge} años y usar ${BRAND} de forma legal.`,
  "Se rigen por la ley colombiana."
]

const SECTIONS: LegalSection[] = [
  {
    id: "aceptacion",
    title: "Aceptación",
    content: (
      <p>
        Estos términos regulan el uso de {BRAND} ({SITE.site.url}), ofrecido por{" "}
        {SITE.legal.owner} ({SITE.legal.ownerType}), de {SITE.location.city},{" "}
        {SITE.location.country}. Al crear una cuenta o usar el servicio aceptas
        estos términos y la{" "}
        <Link href={SITE.routes.legal.privacy}>
          Política de tratamiento de datos personales
        </Link>
        . Si no estás de acuerdo, no uses el servicio. Los aceptas por medios
        electrónicos, con plena validez según la Ley 527 de 1999.
      </p>
    )
  },
  {
    id: "servicio",
    title: "El servicio",
    content: (
      <>
        <p>
          {BRAND} reúne en una sola interfaz modelos de inteligencia artificial
          de varios proveedores: los gratuitos de OpenRouter, los de los
          proveedores cuya clave conectes y modelos que corren en tu navegador.
          Incluye chat por texto y por voz, proyectos con documentos y memoria,
          artefactos, extensiones, conectores con otros servicios y la batalla
          de modelos.
        </p>
        <p>
          <strong>Fase experimental.</strong> El servicio está en desarrollo:
          puede tener fallos, cambiar, pausarse o quitar funciones sin aviso
          previo. Se ofrece gratis y tal como está, sin garantía de
          disponibilidad continua. Guarda una copia de lo que sea importante
          para ti (puedes exportar tus conversaciones en Configuración).
        </p>
      </>
    )
  },
  {
    id: "cuenta",
    title: "Tu cuenta",
    content: (
      <ul>
        <li>
          Debes tener al menos {SITE.legal.minAge} años y dar datos reales.
        </li>
        <li>
          Cuida tu contraseña y el acceso a tu correo o a tu cuenta de Google:
          lo que se haga desde tu cuenta es tu responsabilidad.
        </li>
        <li>
          Avísanos en {EMAIL} si crees que alguien usa tu cuenta sin permiso.
        </li>
        <li>
          Puedes dejar de usar el servicio cuando quieras y pedir que borremos
          tu cuenta.
        </li>
      </ul>
    )
  },
  {
    id: "claves",
    title: "Tus claves y sus costos",
    content: (
      <>
        <p>
          Si conectas la clave de un proveedor (OpenAI, Anthropic, Google,
          OpenRouter y otros), las respuestas con sus modelos se cobran en tu
          cuenta con ese proveedor, según sus precios. {BRAND} no cobra por el
          servicio ni recibe ese dinero.
        </p>
        <p>
          Las cifras de costo que mostramos son informativas: las de OpenRouter
          vienen del proveedor y las demás son estimadas. Los límites de gasto
          de Configuración → Uso son una ayuda, no una garantía: revisa también
          el consumo y los límites en la cuenta de cada proveedor. Tú aceptas y
          cumples los términos de cada proveedor cuya clave conectas.
        </p>
      </>
    )
  },
  {
    id: "uso",
    title: "Uso permitido",
    content: (
      <>
        <p>Te comprometes a no usar {BRAND} para:</p>
        <ul>
          <li>
            Actividades ilegales, o contenido que vulnere derechos de terceros
            (autor, imagen, intimidad, datos personales).
          </li>
          <li>
            Contenido que explote o ponga en riesgo a menores, que incite a la
            violencia o al odio, o que sirva para acosar o engañar a otras
            personas.
          </li>
          <li>
            Crear software malicioso, atacar sistemas, o saltarse las medidas de
            seguridad del servicio o de los servicios conectados.
          </li>
          <li>
            Sobrecargar el servicio, automatizar el acceso sin permiso o
            revender el servicio.
          </li>
          <li>
            Infringir las políticas de uso de los proveedores de IA o de los
            servicios que conectas.
          </li>
        </ul>
        <p>
          Si incumples estas reglas, podemos suspender o cerrar tu cuenta, y
          retirar las extensiones o los enlaces compartidos afectados.
        </p>
      </>
    )
  },
  {
    id: "ia",
    title: "Respuestas de la IA",
    content: (
      <p>
        Las respuestas las generan modelos de IA de terceros: pueden ser
        inexactas, incompletas, desactualizadas u ofensivas, aunque suenen
        seguras. No son asesoría profesional (médica, legal, financiera ni de
        otro tipo). Verifica la información importante y decide bajo tu propio
        criterio. Revisa el código, los documentos y las páginas que cree la IA
        antes de usarlos o publicarlos.
      </p>
    )
  },
  {
    id: "conectores",
    title: "Conectores y extensiones",
    content: (
      <>
        <p>
          Al conectar un servicio (por MCP) autorizas a la IA a usar sus
          herramientas con tu cuenta en ese servicio, para lo que pidas. Las
          acciones que cambian algo piden tu permiso, salvo que actives el modo
          automático o elijas &quot;Sí, siempre&quot;; en esos casos, tú
          respondes por lo que la IA haga en tu nombre. Cada servicio conectado
          se rige por sus propios términos.
        </p>
        <p>
          Las extensiones de la comunidad las crean otras personas. Las
          revisamos antes de publicarlas, pero no garantizamos su
          funcionamiento. Al publicar una extensión declaras que tienes derecho
          a hacerlo y nos permites mostrarla y distribuirla dentro de {BRAND}.
        </p>
      </>
    )
  },
  {
    id: "propiedad",
    title: "Propiedad intelectual",
    content: (
      <>
        <p>
          <strong>Tu contenido es tuyo:</strong> conversaciones, archivos,
          proyectos y lo que la IA crea para ti. Nos das permiso de guardarlo y
          procesarlo solo para prestarte el servicio (por ejemplo, enviarlo al
          modelo que elijas o mostrarlo a quien tenga el enlace que
          compartiste).
        </p>
        <p>
          La marca {BRAND}, su diseño, su orbe y su software son de su autor y
          están protegidos por las normas de derechos de autor (Ley 23 de 1982 y
          Decisión Andina 351 de 1993). El código fuente se publica con la
          licencia indicada en su repositorio.
        </p>
      </>
    )
  },
  {
    id: "responsabilidad",
    title: "Responsabilidad",
    content: (
      <p>
        Prestamos el servicio con diligencia, pero no respondemos por daños que
        vengan de: errores u omisiones de las respuestas de la IA; fallas o
        cambios de los proveedores de IA, de infraestructura o de los servicios
        conectados; el uso de tus claves y sus costos; acciones que autorizaste
        a la IA; ni interrupciones del servicio. Nada en estos términos limita
        los derechos que te da la ley colombiana, incluido el Estatuto del
        Consumidor (Ley 1480 de 2011), en lo que sea aplicable.
      </p>
    )
  },
  {
    id: "cambios",
    title: "Cambios y terminación",
    content: (
      <>
        <p>
          Podemos actualizar estos términos. Si el cambio es importante, te
          avisaremos en el sitio o por correo antes de aplicarlo; si sigues
          usando el servicio después, aceptas la nueva versión. La versión
          vigente es la del {SITE.legal.version}.
        </p>
        <p>
          Puedes cerrar tu cuenta en cualquier momento. Podemos suspenderla o
          cerrarla si incumples estos términos o si el servicio deja de
          prestarse; en ese caso intentaremos avisarte con tiempo para que
          exportes tu contenido.
        </p>
      </>
    )
  },
  {
    id: "ley",
    title: "Ley aplicable y contacto",
    content: (
      <p>
        Estos términos se rigen por las leyes de la República de Colombia.
        Cualquier diferencia se intentará resolver primero de forma directa
        escribiendo a <a href={`mailto:${EMAIL}`}>{EMAIL}</a>; si no hay
        acuerdo, la resolverán los jueces competentes de Colombia, sin perjuicio
        de que acudas a la Superintendencia de Industria y Comercio en lo que le
        corresponda.
      </p>
    )
  }
]

/** Términos y condiciones de uso. */
export function Terms() {
  return (
    <LegalDocument
      title="Términos y condiciones"
      summary={SUMMARY}
      sections={SECTIONS}
      current={SITE.routes.legal.terms}
    />
  )
}
