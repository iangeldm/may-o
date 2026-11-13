# Despliegue en Vercel

May-O Server corre en Vercel como **una sola función** de Node (Fluid compute)
que recibe todas las rutas. Esta guía va de cero a la URL pública
(**`https://may-o-server.vercel.app`**) y a conectar los tres clientes: la web
(`https://may-o.vercel.app`), el escritorio y la app del teléfono.

## Cómo está armado

| Archivo                 | Para qué                                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------ |
| `vercel.json`           | Instala con pnpm, corre `pnpm build`, da 300 s a la función y manda toda ruta a `/api`           |
| `api/index.js`          | La entrada de Vercel: reexporta la app ya compilada (`dist/index.js`)                            |
| `src/index.ts`          | Exporta la app (`export default`); solo escucha un puerto fuera de Vercel (`VERCEL` no es `"1"`) |
| `public/robots.txt`     | Vercel exige una carpeta de salida no vacía; además pide a los buscadores no indexar el API      |
| `src/libs/ai/memory.ts` | `waitUntil` mantiene viva la función mientras se reescriben las memorias después de responder    |

**Por qué no el preset "Express" de Vercel:** compila `src/` archivo por
archivo y deja los alias `@/…` y los imports sin extensión, así que la función
no arranca (`ERR_MODULE_NOT_FOUND`). Con `framework: null`, Vercel corre
`pnpm build` (tsup junta todo en `dist/index.js`) y `api/index.js` lo sirve.

## Antes de empezar

- Cuenta de Vercel y el repo `iangelmanuel/may-o-server` en GitHub.
- La URL y la clave publicable del **mismo** proyecto de Supabase que usan la
  web y el escritorio (Supabase → Project Settings → API).
- El esquema de May-O aplicado en ese proyecto: las migraciones de
  `supabase/migrations/` de este repo, en orden (incluyen `voice_routines`,
  que usa `/api/routines`).
- Opcional: la CLI (`pnpm add -g vercel`) para probar el build en tu equipo.

## Paso a paso

### 1. Probar el build en tu equipo (opcional)

```bash
pnpm install
pnpm build                   # dist/index.js
vercel link                  # una vez: crea .vercel/ (no se sube)
vercel pull                  # trae la configuración y las variables
vercel build                 # mismo build que en Vercel → .vercel/output
```

Si `vercel build` termina con `"status": "ok"`, en Vercel también.

### 2. Crear el proyecto

1. [vercel.com/new](https://vercel.com/new) → **Import** el repo `may-o-server`.
2. **Project Name:** `may-o-server` (la URL queda
   `https://may-o-server.vercel.app`).
3. **Framework Preset:** _Other_ (lo fija `vercel.json`; no cambies Build,
   Output ni Install: también vienen de ahí).
4. **Root Directory:** `./`.
5. Antes de **Deploy**, abre **Environment Variables** (paso 3).

### 3. Variables de entorno

En **Settings → Environment Variables**, para _Production_ y _Preview_:

| Variable                                             | Valor                                                                                          | Por qué                                                                                                                                       |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `SUPABASE_URL`                                       | `https://<proyecto>.supabase.co`                                                               | Obligatoria: sin ella la función no arranca                                                                                                   |
| `SUPABASE_PUBLISHABLE_KEY`                           | `sb_publishable_…`                                                                             | Obligatoria. Es pública; RLS protege los datos                                                                                                |
| `PUBLIC_URL`                                         | `https://may-o-server.vercel.app`                                                              | Adonde vuelven Google (`/api/auth/callback`) y los conectores (`/api/mcp/oauth/callback`). Si falta, se usa la URL de producción del proyecto |
| `ALLOWED_ORIGINS`                                    | `https://may-o.vercel.app,http://127.0.0.1:47831,http://localhost:47831,http://localhost:3000` | La web y la ventana del escritorio llaman desde un navegador (CORS); también son las únicas vueltas permitidas de Google y de los conectores  |
| `TRUST_PROXY`                                        | `1`                                                                                            | Vercel es un proxy: así los límites por minuto ven la IP real                                                                                 |
| `ENABLE_LOCAL_MODELS`                                | `false`                                                                                        | En la nube `localhost` no es el equipo de la persona (riesgo de SSRF)                                                                         |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Los de tu base en [upstash.com](https://upstash.com) (REST API)                                | Opcionales: límites por minuto compartidos entre instancias                                                                                   |
| `LOG_LEVEL`                                          | `info`                                                                                         | Una línea JSON por petición en los logs de Vercel                                                                                             |
| `ENABLE_EXPERIMENTAL_COREPACK`                       | `1`                                                                                            | Usa el pnpm de `packageManager` (11) en vez del que Vercel adivina                                                                            |
| `GOOGLE_MCP_CLIENT_ID`, `GOOGLE_MCP_CLIENT_SECRET`   | Del cliente OAuth de Google Cloud (paso 6)                                                     | Opcionales: los 5 conectores de Google. Marca el secreto como _Sensitive_                                                                     |
| `SLACK_MCP_CLIENT_ID`, `SLACK_MCP_CLIENT_SECRET`     | De la app de Slack (paso 6)                                                                    | Opcionales: el conector de Slack                                                                                                              |

`ALLOWED_ORIGINS` se compara exacto con el `Origin` del navegador: sin `/` al
final y con el esquema correcto. La app del teléfono no manda `Origin` y vuelve
por `mayo://`, que se acepta siempre; `exp://` (Expo Go) solo con un server
local: en producción y en Vercel se rechaza.

No hacen falta `HOST`, `PORT` ni `NODE_ENV`: Vercel pone `VERCEL=1` y
`NODE_ENV=production`, y la función no escucha un puerto. **Nunca** pongas una
clave `service_role` ni claves de proveedores de IA: viven en Supabase
(`provider_keys`, cifradas con Supabase Vault) y se leen con la sesión de cada persona. Los secretos de los
conectores (`GOOGLE_MCP_*`, `SLACK_MCP_*`) van **solo aquí**: ningún cliente
los lleva.

### 4. Desplegar y comprobar

Pulsa **Deploy**. Cuando termine:

```bash
curl https://may-o-server.vercel.app/api/health
# {"ok":true,"name":"May-O","version":"0.2.0"}

curl -i https://may-o-server.vercel.app/api/profile
# 401 Inicia sesión.
```

Si `health` falla, mira **Deployments → (el último) → Logs**: un error
`Revisa el archivo .env:` dice qué variable falta.

### 5. Ajustes del proyecto

- **Settings → Functions → Fluid Compute:** activado (viene así en proyectos
  nuevos). Es lo que permite `waitUntil` y streams largos.
- **Settings → Functions → Function Region:** la más cercana a la región de
  Supabase (si Supabase está en `us-east-1`, deja `iad1`). Cada consulta va a
  la base: la distancia se nota.
- **Settings → Deployment Protection:** la protección estándar exige iniciar
  sesión en Vercel para abrir las _Preview_. La URL de producción queda pública
  (el API ya pide token). Para probar una Preview desde las apps, usa un
  _Protection Bypass_ o desactívala.

### 6. Inicios de sesión externos

**Supabase → Authentication → URL Configuration**

- **Site URL:** `https://may-o.vercel.app` (adonde llevan los correos de
  confirmación: `sign-up` no manda otra dirección).
- **Redirect URLs** (la vuelta de "Entrar con Google" es este servidor, no un
  cliente):
  - `https://may-o-server.vercel.app/api/auth/callback`
  - `http://127.0.0.1:4000/api/auth/callback` (desarrollo)

Si la dirección no está en la lista, Supabase vuelve a la Site URL y el inicio
de sesión no termina.

**Supabase → Authentication → Sign In / Providers → Google:** activado, con el
_Client ID_ y _Client Secret_ de un cliente OAuth de Google Cloud (tipo
_Aplicación web_) cuyo **URI de redirección autorizado** es el de Supabase:
`https://<project-ref>.supabase.co/auth/v1/callback`. Ese cliente es distinto
del de los conectores.

Cómo vuelve cada cliente: el cliente abre
`/api/auth/google?returnTo=<su dirección>`; el servidor guarda el verificador
PKCE en una cookie, manda a Google por Supabase con
`redirectTo=<PUBLIC_URL>/api/auth/callback` y, al volver, redirige a
`returnTo#access_token=…&refresh_token=…&expires_at=…`. `returnTo` lo decide
el cliente y se acepta solo si es `mayo://` (`exp://`/`exps://` solo fuera de
producción) o un origen de
`ALLOWED_ORIGINS`:

| Cliente    | `returnTo`                                                          |
| ---------- | ------------------------------------------------------------------- |
| Web        | `https://may-o.vercel.app/auth/callback`                            |
| Escritorio | `mayo://auth/callback` (Google se abre en el navegador del sistema) |
| Teléfono   | `mayo://auth/callback` (en Expo Go, `exp://…/--/auth/callback`)     |

**Conectores de Google (Google Cloud, otro cliente OAuth tipo _Aplicación
web_):** URIs de redirección autorizados
`https://may-o-server.vercel.app/api/mcp/oauth/callback` y
`http://127.0.0.1:4000/api/mcp/oauth/callback`. Activa Gmail, Google Calendar,
Google Drive, Google Docs y Google Sheets API y sus servidores MCP
(`gmailmcp`, `calendarmcp`, `drivemcp`, `docsmcp`, `sheetsmcp`
`.googleapis.com`). Los permisos que se piden están en `src/libs/mcp/catalog.ts`.

**Slack (api.slack.com/apps):** en _OAuth & Permissions_, la Redirect URL
`https://may-o-server.vercel.app/api/mcp/oauth/callback`. El código no pide
scopes propios para Slack: los define la app según la documentación de su
servidor MCP.

El servicio vuelve a `/api/mcp/oauth/callback`, que reenvía `code` y `state` a
la dirección que el cliente dio en `x-app-return` (la web y el escritorio:
`<su origen>/api/mcp/oauth/callback`; el teléfono: `mayo://mcp-oauth`), y el
cliente termina en `POST /api/mcp/oauth/finish`. La guía paso a paso de cada
conector está en [`conectores.md`](conectores.md).

### 7. Conectar los clientes

Sin `/api` al final: los clientes lo agregan.

**Web** (variables del proyecto `may-o` en Vercel):

```env
NEXT_PUBLIC_API_URL=https://may-o-server.vercel.app
NEXT_PUBLIC_SITE_URL=https://may-o.vercel.app
```

**Escritorio** (`may-o-desktop/.env`, se mete en el instalador; no es secreto):

```env
NEXT_PUBLIC_API_URL=https://may-o-server.vercel.app
```

**Teléfono** (`may-o-app/.env`):

```env
EXPO_PUBLIC_API_URL=https://may-o-server.vercel.app
```

Reconstruye cada cliente después de cambiarlo (las `NEXT_PUBLIC_*` /
`EXPO_PUBLIC_*` se fijan al compilar).

### 8. Despliegues siguientes

Cada push a `main` despliega producción; cada rama o PR, una Preview. Las
Preview tienen otra URL: Google y los conectores solo vuelven a `PUBLIC_URL`,
así que pruébalos en producción o en local. El CI de GitHub
(`.github/workflows/ci.yml`) sigue revisando tipos, lint, pruebas y build antes
de unir.

## Límites de Vercel que cambian el comportamiento

| Límite                                    | Efecto en May-O                                                                                                                                        |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Cuerpo máximo 4.5 MB** por petición     | Gana sobre `jsonLimit` (25 MB) y `fileSizeMb` (10 MB): un chat con adjuntos grandes o un documento de proyecto de más de 4.5 MB recibe `413` de Vercel |
| **Duración máxima** 300 s (`vercel.json`) | Hobby llega hasta 300 s; Pro hasta 800 s. Un chat con muchas herramientas que pase de ahí se corta                                                     |
| **Límites por minuto en memoria**         | Sin Upstash, cada instancia cuenta aparte: con tráfico alto el tope real es mayor. Con `UPSTASH_REDIS_REST_*` el tope es global                        |
| **Sin `localhost`**                       | Ollama / LM Studio no funcionan desde la nube: para eso, el servidor corre en tu equipo (`pnpm start`)                                                 |

## Volver a correrlo fuera de Vercel

Nada cambia: `pnpm build && pnpm start` escucha en `HOST:PORT` como antes. El
mismo `dist/index.js` sirve para Vercel, un VPS, Render o Docker.
