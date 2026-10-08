import Link from "next/link"
import { SITE } from "@/config/site"
import { LegalDocument, type LegalSection } from "../components/legal-document"
import { ON_REQUEST } from "../libs/legal"

const BRAND = SITE.brand.name
const EMAIL = SITE.contact.email

const SUMMARY = [
  `${SITE.legal.owner} (${SITE.legal.ownerType}) es responsable de tus datos en ${BRAND}, conforme a la Ley 1581 de 2012 y sus decretos.`,
  "Usamos tus datos para darte el servicio: tu cuenta, tus conversaciones, tus proyectos y tu configuración. No los vendemos ni los usamos para publicidad.",
  "Tus mensajes se envían al proveedor de IA del modelo que eliges (OpenRouter, OpenAI, Anthropic, Google…), o se procesan en tu propio navegador si usas un modelo local.",
  `Puedes conocer, actualizar, corregir y borrar tus datos, y revocar tu autorización, escribiendo a ${EMAIL}.`,
  `${BRAND} es para mayores de ${SITE.legal.minAge} años.`
]

const SECTIONS: LegalSection[] = [
  {
    id: "responsable",
    title: "Responsable del tratamiento",
    content: (
      <>
        <p>
          El responsable del tratamiento de tus datos personales en {BRAND} (el
          sitio {SITE.site.url} y sus servicios) es:
        </p>
        <ul>
          <li>
            <strong>Nombre:</strong> {SITE.legal.owner} ({SITE.legal.ownerType}
            ).
          </li>
          <li>
            <strong>Identificación:</strong> {SITE.legal.ownerId || ON_REQUEST}.
          </li>
          <li>
            <strong>Domicilio:</strong> {SITE.legal.address || ON_REQUEST},{" "}
            {SITE.location.city}, {SITE.location.country}.
          </li>
          <li>
            <strong>Correo:</strong> <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
          </li>
          <li>
            <strong>Teléfono:</strong> {SITE.contact.countryCode}{" "}
            {SITE.contact.phone}
          </li>
        </ul>
        <p>
          Esta política cumple la Ley Estatutaria 1581 de 2012, el Decreto 1377
          de 2013 (compilado en el Decreto Único Reglamentario 1074 de 2015) y
          las instrucciones de la Superintendencia de Industria y Comercio
          (SIC), autoridad de protección de datos en Colombia.
        </p>
      </>
    )
  },
  {
    id: "datos",
    title: "Qué datos tratamos",
    content: (
      <>
        <p>Solo los que hacen falta para que el servicio funcione:</p>
        <ul>
          <li>
            <strong>Tu cuenta:</strong> nombre, correo, contraseña (guardada
            cifrada por nuestro proveedor de autenticación; nunca la vemos) y,
            si entras con Google, tu nombre, correo y foto de perfil de Google.
            También tu nombre de usuario, si eliges uno.
          </li>
          <li>
            <strong>Lo que nos cuentas para personalizar:</strong> cómo quieres
            que te llamemos, a qué te dedicas, lo que escribas sobre ti, tus
            instrucciones para la IA y la memoria que la IA anota de tus
            conversaciones (la puedes ver, corregir, borrar o apagar).
          </li>
          <li>
            <strong>Tu contenido:</strong> conversaciones, archivos e imágenes
            que adjuntas, proyectos con sus documentos e instrucciones,
            extensiones y skills que creas, y las conversaciones que decides
            compartir por enlace.
          </li>
          <li>
            <strong>Tus claves y conexiones:</strong> las claves de API de los
            proveedores de IA que conectes, y las conexiones a otros servicios
            (conectores MCP) con sus credenciales o permisos de acceso.
          </li>
          <li>
            <strong>Datos de uso:</strong> qué modelo respondió, cuántos tokens
            usó, cuánto costó y cuándo, para mostrarte tu uso y tus límites de
            gasto.
          </li>
          <li>
            <strong>Datos técnicos:</strong> las cookies de sesión y los ajustes
            guardados en tu navegador, descritos en la{" "}
            <Link href={SITE.routes.legal.cookies}>Política de cookies</Link>.
          </li>
        </ul>
        <p>
          <strong>Datos sensibles:</strong> no te pedimos datos sensibles
          (salud, origen étnico, orientación política, religiosa o sexual,
          biométricos, entre otros). Si decides escribirlos en una conversación,
          no estás obligado a hacerlo: te recomendamos no compartirlos. La
          memoria de la IA tiene instrucciones para no guardarlos.
        </p>
      </>
    )
  },
  {
    id: "finalidades",
    title: "Para qué los usamos",
    content: (
      <ul>
        <li>
          Crear y administrar tu cuenta, y permitirte iniciar sesión (con correo
          o con Google).
        </li>
        <li>
          Responder tus mensajes con el modelo de IA que elijas, con tus
          instrucciones, tu memoria y el contexto de tus proyectos.
        </li>
        <li>
          Guardar tus conversaciones, archivos, proyectos y configuración para
          que los uses desde cualquier equipo.
        </li>
        <li>
          Usar tus claves y conexiones solo cuando tú lo pides, para hablar con
          el proveedor o el servicio que conectaste.
        </li>
        <li>Mostrarte tu uso, tu gasto y avisarte de tus límites de gasto.</li>
        <li>
          Revisar las extensiones que publicas en la comunidad antes de
          mostrarlas a otras personas.
        </li>
        <li>
          Proteger el servicio, prevenir abusos y atender tus consultas y
          reclamos.
        </li>
        <li>
          Cumplir obligaciones legales y requerimientos de autoridades
          competentes.
        </li>
      </ul>
    )
  },
  {
    id: "terceros",
    title: "Con quién compartimos tus datos",
    content: (
      <>
        <p>
          No vendemos, alquilamos ni cedemos tus datos. Para prestarte el
          servicio, otros los tratan por encargo nuestro o porque tú lo pides:
        </p>
        <ul>
          <li>
            <strong>Infraestructura (encargados):</strong> Vercel (alojamiento
            del sitio y del servidor de {BRAND}, por donde pasan tus datos entre
            la web, la app de escritorio, la del teléfono y los demás servicios)
            y Supabase (base de datos, autenticación y archivos). Tratan tus
            datos solo para prestarnos su servicio.
          </li>
          <li>
            <strong>Google:</strong> si entras con tu cuenta de Google, Google
            nos confirma quién eres; su tratamiento sigue la política de
            privacidad de Google.
          </li>
          <li>
            <strong>Proveedores de IA que tú eliges:</strong> cuando envías un
            mensaje, el texto, los archivos que adjuntas y el contexto necesario
            van al proveedor del modelo elegido (por ejemplo OpenRouter, OpenAI,
            Anthropic, Google, Groq, DeepSeek, Mistral, xAI o ElevenLabs para
            las voces). Cada uno trata esos datos según sus propios términos.
            Los modelos gratuitos de OpenRouter pueden guardar o usar tus
            mensajes según las reglas de cada proveedor: no los uses para
            información confidencial.
          </li>
          <li>
            <strong>Servicios que conectas:</strong> si conectas un servicio por
            MCP (por ejemplo Notion, Gmail o Canva) o instalas una extensión con
            conectores, la IA les envía lo necesario para la acción que pediste.
            Las acciones que cambian algo te piden permiso antes, salvo que
            elijas lo contrario.
          </li>
          <li>
            <strong>Enlaces compartidos:</strong> si compartes una conversación,
            cualquiera con el enlace puede leerla (sin tus archivos adjuntos ni
            lo que devolvieron tus herramientas) hasta que dejes de compartirla.
          </li>
          <li>
            <strong>Autoridades:</strong> cuando una ley o una orden de
            autoridad competente lo exija.
          </li>
        </ul>
        <p>
          <strong>Modelos en tu navegador:</strong> si usas un modelo que corre
          en tu navegador, tus mensajes se procesan en tu equipo; solo la
          conversación se guarda en tu cuenta.
        </p>
      </>
    )
  },
  {
    id: "transferencias",
    title: "Transferencias internacionales",
    content: (
      <p>
        Nuestros proveedores de infraestructura y de IA tienen servidores fuera
        de Colombia, principalmente en Estados Unidos. Al aceptar esta política
        autorizas, de forma expresa, la transferencia y transmisión
        internacional de tus datos a esos proveedores para las finalidades
        descritas, como lo permite el artículo 26 de la Ley 1581 de 2012.
        Elegimos proveedores con medidas de seguridad reconocidas y solo les
        enviamos lo necesario.
      </p>
    )
  },
  {
    id: "derechos",
    title: "Tus derechos",
    content: (
      <>
        <p>Como titular de tus datos tienes derecho a:</p>
        <ol>
          <li>
            Conocer, actualizar y rectificar tus datos, incluso los parciales,
            inexactos o incompletos.
          </li>
          <li>Pedir prueba de la autorización que nos diste.</li>
          <li>Ser informado del uso que le damos a tus datos.</li>
          <li>
            Presentar quejas ante la Superintendencia de Industria y Comercio
            por infracciones a la ley, después de agotar el trámite con
            nosotros.
          </li>
          <li>
            Revocar la autorización y pedir que borremos tus datos, cuando no
            haya un deber legal o contractual de conservarlos.
          </li>
          <li>Acceder gratis a tus datos.</li>
        </ol>
        <p>
          Muchos de estos derechos los ejerces tú mismo en Configuración:
          corriges tu perfil, ves y borras tu memoria, exportas tus
          conversaciones, borras chats, archivos, claves y conexiones.
        </p>
      </>
    )
  },
  {
    id: "procedimiento",
    title: "Consultas y reclamos",
    content: (
      <>
        <p>
          Escríbenos a <a href={`mailto:${EMAIL}`}>{EMAIL}</a> desde el correo
          de tu cuenta, con tu nombre, lo que pides y, si aplica, los documentos
          que lo soporten.
        </p>
        <ul>
          <li>
            <strong>Consultas</strong> (conocer tus datos o cómo los usamos):
            respondemos en máximo 10 días hábiles. Si no alcanzamos, te avisamos
            el motivo y respondemos en máximo 5 días hábiles más.
          </li>
          <li>
            <strong>Reclamos</strong> (corregir, actualizar, borrar o revocar):
            respondemos en máximo 15 días hábiles desde que los recibimos
            completos. Si no alcanzamos, te avisamos el motivo y respondemos en
            máximo 8 días hábiles más. Si al reclamo le falta información, te
            pedimos completarlo en 5 días; si pasan 2 meses sin respuesta, se
            entiende que desististe.
          </li>
          <li>
            <strong>Borrar tu cuenta:</strong> pídelo por correo; borramos tu
            cuenta con su contenido, salvo lo que la ley nos obligue a
            conservar.
          </li>
        </ul>
        <p>
          Si no quedas conforme, puedes acudir a la Superintendencia de
          Industria y Comercio (www.sic.gov.co).
        </p>
      </>
    )
  },
  {
    id: "seguridad",
    title: "Seguridad",
    content: (
      <>
        <p>Cuidamos tus datos con medidas técnicas y organizativas:</p>
        <ul>
          <li>Conexión cifrada (HTTPS) en todo el sitio.</li>
          <li>
            Cada persona solo puede leer y cambiar lo suyo: la base de datos lo
            aplica en cada consulta (seguridad a nivel de fila).
          </li>
          <li>
            Tus claves de API y credenciales solo las usa el servidor y nunca
            vuelven a tu navegador; en la interfaz solo ves sus últimos 4
            caracteres.
          </li>
          <li>
            Tus archivos se guardan en almacenamiento privado y se abren con
            enlaces temporales.
          </li>
          <li>
            Las vistas previas de páginas creadas por la IA corren aisladas y no
            pueden leer tu sesión.
          </li>
        </ul>
        <p>
          Ningún sistema es infalible. Si ocurre un incidente que afecte tus
          datos, te avisaremos y lo informaremos a la autoridad como lo pide la
          ley.
        </p>
      </>
    )
  },
  {
    id: "conservacion",
    title: "Cuánto tiempo los guardamos",
    content: (
      <p>
        Guardamos tus datos mientras tengas tu cuenta o hasta que los borres. Lo
        que borras (una conversación, un archivo, una clave, tu memoria) se
        elimina de la base de datos. El registro de uso (modelo, tokens y costo)
        se conserva aunque borres tus chats, para tu historial de gasto, y se
        borra con tu cuenta. Podemos conservar lo mínimo que la ley exija o el
        tiempo necesario para atender un reclamo.
      </p>
    )
  },
  {
    id: "menores",
    title: "Menores de edad",
    content: (
      <p>
        {BRAND} es para mayores de {SITE.legal.minAge} años. No recolectamos a
        sabiendas datos de menores de edad. Si conoces una cuenta de un menor,
        escríbenos y la borraremos.
      </p>
    )
  },
  {
    id: "autorizacion",
    title: "Autorización y cambios",
    content: (
      <>
        <p>
          Al crear tu cuenta (con correo o con Google) declaras que leíste esta
          política y nos autorizas, de forma previa, expresa e informada, a
          tratar tus datos como se describe aquí. Guardamos la fecha y la
          versión que aceptaste como prueba de tu autorización.
        </p>
        <p>
          Si cambiamos esta política de forma importante, te avisaremos en el
          sitio o por correo antes de aplicar los cambios, y te pediremos una
          nueva autorización cuando la ley lo exija. La versión vigente es la
          del {SITE.legal.version}.
        </p>
      </>
    )
  }
]

/** Política de tratamiento de datos personales (Ley 1581 de 2012). */
export function PrivacyPolicy() {
  return (
    <LegalDocument
      title="Política de tratamiento de datos personales"
      summary={SUMMARY}
      sections={SECTIONS}
      current={SITE.routes.legal.privacy}
    />
  )
}
