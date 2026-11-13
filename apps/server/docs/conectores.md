# MCP: cómo conectar los conectores

Guía paso a paso para que May-O (web, escritorio y teléfono) pueda usar Gmail,
Calendar, Drive, Docs, Sheets, Slack y el resto de conectores de cada persona.
Marca cada casilla al terminar. El despliegue del server está en
[`despliegue.md`](despliegue.md).

## Cómo funciona

- El catálogo vive en `apps/server/src/libs/mcp/catalog.ts` (copia en
  `apps/desktop/src/libs/mcp/catalog.ts`). Los clientes lo piden con
  `GET /api/connectors`.
- Cuatro tipos de conector:

| Tipo                         | Servicios                                                                                                                                    | Qué configuras                                |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| **OAuth con cliente propio** | Gmail, Google Calendar, Google Drive, Google Docs, Google Sheets, Slack                                                                      | Un cliente OAuth y sus variables en el server |
| **OAuth automático**         | Notion, Linear, Asana, monday.com, Jira/Confluence, Todoist, Canva, Figma, Miro, Webflow, Vercel, Sentry, Stripe, PayPal, Intercom, Airtable | Nada: el server se registra solo              |
| **Con clave**                | GitHub, HubSpot, Zapier                                                                                                                      | Nada: cada persona pega su token en la app    |
| **Sin clave**                | DeepWiki, Context7                                                                                                                           | Nada                                          |

- **Google y Slack no aparecen** hasta que el server tenga `GOOGLE_MCP_*` /
  `SLACK_MCP_*` (ver `availableConnectors()` en
  `apps/server/src/libs/mcp/oauth-clients.ts`).
- Todo OAuth vuelve a **una sola dirección**:
  `https://may-o-server.vercel.app/api/mcp/oauth/callback`. El server reenvía
  `code` y `state` al cliente (web: `<origen>/api/mcp/oauth/callback`;
  escritorio y teléfono: `mayo://mcp-oauth`) y el cliente termina con
  `POST /api/mcp/oauth/finish`.
- Los secretos (`*_CLIENT_SECRET`) van **solo en may-o-server**.

---

## Paso 0. Revisar el server (Vercel → `may-o-server` → Environment Variables)

- [ ] `PUBLIC_URL` = `https://may-o-server.vercel.app` (sin `/` al final).
- [ ] `ALLOWED_ORIGINS` =
      `https://may-o.vercel.app,http://127.0.0.1:47831,http://localhost:47831,http://localhost:3000`
- [ ] `https://may-o-server.vercel.app/api/health` responde `{"ok":true,...}`.

> Las **Preview** de Vercel tienen otra URL: los proveedores solo vuelven a
> `PUBLIC_URL`. Prueba los conectores en producción o en local.

---

## Paso 1. Google (Gmail, Calendar, Drive, Docs, Sheets)

Es un cliente OAuth **distinto** del de «Entrar con Google» (ese vuelve a
Supabase). No reutilices el mismo. Puede estar en el mismo proyecto de Google
Cloud.

Guía oficial de referencia:
<https://developers.google.com/workspace/gmail/api/guides/configure-mcp-server>

### 1.1 Proyecto

- [ ] <https://console.cloud.google.com> → elige el proyecto de May-O (arriba a
      la izquierda).

### 1.2 Activar las APIs y sus servidores MCP

**APIs y servicios → Biblioteca** → busca y pulsa **Habilitar** en cada una:

- [ ] Gmail API · Google Calendar API · Google Drive API · Google Docs API ·
      Google Sheets API
- [ ] Los servidores MCP de cada una:

| Conector | Servicio a habilitar         | URL que usa May-O                           |
| -------- | ---------------------------- | ------------------------------------------- |
| Gmail    | `gmailmcp.googleapis.com`    | `https://gmailmcp.googleapis.com/mcp/v1`    |
| Calendar | `calendarmcp.googleapis.com` | `https://calendarmcp.googleapis.com/mcp/v1` |
| Drive    | `drivemcp.googleapis.com`    | `https://drivemcp.googleapis.com/mcp/v1`    |
| Docs     | `docsmcp.googleapis.com`     | `https://docsmcp.googleapis.com/mcp/v1`     |
| Sheets   | `sheetsmcp.googleapis.com`   | `https://sheetsmcp.googleapis.com/mcp/v1`   |

Si no los encuentras en la Biblioteca, con la CLI de Google Cloud
(`gcloud`) es una línea por servicio:

```bash
gcloud services enable gmailmcp.googleapis.com calendarmcp.googleapis.com drivemcp.googleapis.com docsmcp.googleapis.com sheetsmcp.googleapis.com --project=TU_PROYECTO
```

### 1.3 Pantalla de consentimiento (Google Auth Platform)

- [ ] **Branding:** nombre `May-O`, correo de soporte, logo (opcional), página
      principal `https://may-o.vercel.app`, privacidad
      `https://may-o.vercel.app/privacidad` y términos.
- [ ] **Dominios autorizados:** `vercel.app` (o tu dominio propio).
- [ ] **Público:** **Externo** (para que cualquier persona pueda conectar).
- [ ] **Acceso a datos → Agregar o quitar permisos** (los que pide `catalog.ts`,
      todos con prefijo `https://www.googleapis.com/auth/`):

| Conector | Permisos                                                                                 |
| -------- | ---------------------------------------------------------------------------------------- |
| Gmail    | `gmail.readonly`, `gmail.compose`                                                        |
| Calendar | `calendar.calendarlist.readonly`, `calendar.events.freebusy`, `calendar.events.readonly` |
| Drive    | `drive.readonly`, `drive.file`                                                           |
| Docs     | `drive.readonly`, `drive.file`, `documents.readonly`, `documents`                        |
| Sheets   | `drive.readonly`, `drive.file`, `spreadsheets.readonly`, `spreadsheets`                  |

- [ ] **Usuarios de prueba:** tu correo y el de quien vaya a probar.

### 1.4 Crear el cliente OAuth

**Google Auth Platform → Clientes → Crear cliente**:

- [ ] Tipo: **Aplicación web**. Nombre: `May-O conectores`.
- [ ] **URIs de redirección autorizados:**
  - `https://may-o-server.vercel.app/api/mcp/oauth/callback`
  - `http://127.0.0.1:4000/api/mcp/oauth/callback` (server en local)
- [ ] Orígenes de JavaScript: vacío.
- [ ] **Crear** y copia el **ID de cliente** y el **Secreto**.

### 1.5 Variables en el server

**Vercel → `may-o-server` → Settings → Environment Variables** (Production):

- [ ] `GOOGLE_MCP_CLIENT_ID` = `…apps.googleusercontent.com`
- [ ] `GOOGLE_MCP_CLIENT_SECRET` = el secreto (márcalo **Sensitive**)
- [ ] **Redeploy** del último despliegue (las variables no se aplican solas).
- [ ] Para el server en local: lo mismo en `apps/server/.env`.

### 1.6 Probar

- [ ] Web o escritorio: **Extensiones → Mías → Conectores**: aparece el grupo
      **Google**.
- [ ] **+** en Gmail → **Iniciar sesión** → tu cuenta (de Usuarios de prueba) →
      **Continuar** en «Google no verificó esta app» → acepta los permisos.
- [ ] La conexión muestra sus herramientas.
- [ ] En el chat, con un modelo que diga «Usa herramientas»: «¿Qué correos tengo
      sin leer de hoy?». Repite con Calendar («¿Qué tengo mañana?») y Drive.
- [ ] En el teléfono: lo mismo; vuelve por `mayo://mcp-oauth`.

### 1.7 Abrirlo a todo el mundo (cuando lances)

Mientras la app esté en **Prueba**: máximo 100 usuarios de prueba y los tokens
caducan **a los 7 días** (verás «Falta iniciar sesión» cada semana).

Para que cualquier persona conecte su Gmail:

- [ ] **Público → Publicar app.**
- [ ] **Verificación de Google:** dominio propio verificado en Search Console
      (con `vercel.app` no se puede verificar: necesitas un dominio tuyo),
      páginas de privacidad y términos en ese dominio, video mostrando cómo
      May-O usa cada permiso, y justificación por permiso.
- [ ] Gmail (`gmail.readonly`, `gmail.compose`) y `drive.readonly` son
      **restringidos**: además piden una **evaluación de seguridad** (CASA) por
      un laboratorio aprobado, que se renueva cada año y puede tener costo.
      Para empezar puedes publicar solo Calendar, Docs, Sheets y `drive.file`
      (sensibles, sin evaluación) y dejar Gmail en prueba.
- [ ] La política de privacidad debe decir qué datos de Google se leen, que no
      se venden ni se usan para entrenar modelos, y cómo borrarlos (requisito
      de la _Limited Use policy_ de Google).

---

## Paso 2. Slack

- [ ] <https://api.slack.com/apps> → **Create New App → From scratch** →
      `May-O`, tu workspace.
- [ ] **OAuth & Permissions → Redirect URLs:**
      `https://may-o-server.vercel.app/api/mcp/oauth/callback` → **Save URLs**.
- [ ] **User Token Scopes:** los que pida la documentación del MCP de Slack
      (`https://mcp.slack.com/mcp`) para buscar, leer canales y enviar mensajes.
- [ ] Si la doc de Slack lo pide, activa el acceso MCP/agentes de la app.
- [ ] **Basic Information → App Credentials:** copia Client ID y Client Secret.
- [ ] Vercel (`may-o-server`): `SLACK_MCP_CLIENT_ID` y `SLACK_MCP_CLIENT_SECRET`
      (Sensitive) → **Redeploy**.
- [ ] Probar: grupo Trabajo en equipo → **Slack** → **+** → autorizar.
- [ ] Para otros workspaces: **Manage Distribution → Activate Public Distribution**.

---

## Paso 3. Conectores OAuth automáticos (Notion, Figma, Vercel, Linear…)

Nada en paneles: el server se registra solo la primera vez.

- [ ] Prueba uno: **Conectores → Notion → + → Iniciar sesión** → elige páginas →
      vuelve a la app.
- [ ] Si un servicio no deja iniciar sesión, solo acepta apps que aprobó: queda
      fuera hasta que lo acepten (no es error de configuración).

## Paso 4. Conectores con clave (GitHub, HubSpot, Zapier)

Cada persona en la app: **Conectores → + → pega la clave → Guardar y conectar**.

| Servicio | Dónde sale la clave                                                                                                         |
| -------- | --------------------------------------------------------------------------------------------------------------------------- |
| GitHub   | <https://github.com/settings/personal-access-tokens> → Fine-grained (repos y permisos Contents, Issues, Pull requests)      |
| HubSpot  | Configuración → Integraciones → Apps privadas → token                                                                       |
| Zapier   | <https://mcp.zapier.com> → crea un servidor MCP → elige acciones (Outlook, Teams, Excel…) → clave. Sirve para Microsoft 365 |

## Paso 5. Sin clave

- [ ] **DeepWiki** y **Context7**: **+** y listo. Útiles para comprobar que el
      modelo usa herramientas antes de pelear con OAuth.

## Paso 6. Servidores MCP locales (solo escritorio)

Programas de tu PC que May-O arranca por stdio. No pasan por el server; se
guardan en `%APPDATA%\May-O\mcp-local.json` (instalada; en desarrollo,
`%APPDATA%\may-o-desktop\`).

- [ ] Ten instalado lo que use el comando (Node para `npx`, `uv` para `uvx`).
- [ ] **Conectores → Servidores locales → Agregar:** comando (`npx`),
      argumentos (`-y`, `@modelcontextprotocol/server-filesystem`,
      `C:\Users\IAnge\Documents`), variables de entorno → **Probar**.

---

## Problemas frecuentes

| Síntoma                                               | Causa y solución                                                                                                       |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| No aparece el grupo Google (o Slack)                  | Faltan `GOOGLE_MCP_CLIENT_ID`/`_SECRET` en may-o-server, o no hiciste Redeploy                                         |
| `Error 400: redirect_uri_mismatch`                    | La URI del cliente no es exactamente `https://may-o-server.vercel.app/api/mcp/oauth/callback`, o `PUBLIC_URL` está mal |
| `Error 403: access_denied` / «app en prueba»          | Tu correo no está en **Usuarios de prueba**                                                                            |
| «API has not been used in project… or it is disabled» | Habilita la API **y** su servicio `*mcp.googleapis.com` (1.2). El mensaje trae el enlace                               |
| Google pide iniciar sesión cada semana                | Normal en Prueba (tokens de 7 días). Se arregla al publicar (1.7)                                                      |
| Vuelve a localhost después de iniciar sesión          | `PUBLIC_URL` falta o vale `127.0.0.1`                                                                                  |
| «Origen no permitido» al volver                       | El origen no está en `ALLOWED_ORIGINS` (sin `/` final, esquema correcto)                                               |
| Funciona en producción pero no en una Preview         | Esperado: los proveedores solo vuelven a `PUBLIC_URL`                                                                  |
| «El servidor rechazó la clave»                        | Token mal copiado o vencido (GitHub/HubSpot/Zapier)                                                                    |
| La IA no usa ninguna herramienta                      | Elige un modelo que diga «Usa herramientas» y revisa que la conexión esté encendida                                    |

Más detalle: `apps/server/docs/despliegue.md` y `apps/desktop/docs/conexiones.md`.
