# API

Todas las rutas cuelgan de `/api`: `https://may-o-server.vercel.app/api` en
producción y `http://127.0.0.1:4000/api` en local. Las llaman la web
(`may-o`), el escritorio (`may-o-desktop`) y la app (`may-o-app`). Las privadas
exigen:

```http
Authorization: Bearer <access_token de Supabase>
```

**Errores:** texto plano en español con su código HTTP (igual que la web), por ejemplo `401 Inicia sesión.` o `400 Elige un modelo.`. Las rutas de formularios (subir archivos, "Datos de la cuenta", `/api/auth/*`) responden en cambio un `ActionResult` en JSON con status 200.

| Código | Cuándo                                                                                      |
| ------ | ------------------------------------------------------------------------------------------- |
| `400`  | El cuerpo no pasa la validación, falta una clave de proveedor o se llegó al límite de gasto |
| `401`  | Sin token, o el token no es válido o venció                                                 |
| `404`  | La conversación no existe o es de otra persona; ruta inexistente                            |
| `413`  | El cuerpo o el archivo son demasiado grandes                                                |
| `429`  | Demasiadas peticiones por minuto (`RateLimit` en las cabeceras)                             |
| `502`  | El proveedor de voces o la herramienta de un conector fallaron                              |
| `500`  | Error interno (sin detalles; mira el registro con el `X-Request-Id`)                        |

---

## `GET /api/health`

Pública. Para monitores y para saber si el servidor está arriba.

```json
{ "ok": true, "name": "May-O", "version": "0.2.0" }
```

## `GET /api/profile`

El perfil de quien llama. **Nunca trae claves**: de cada proveedor solo sus últimos 4 caracteres.

```json
{
  "id": "…",
  "email": "persona@correo.com",
  "fullName": "…",
  "nickname": "…",
  "memoryEnabled": true,
  "defaultModel": "openrouter:openrouter/free",
  "defaultEffort": "medium",
  "showPaidModels": false,
  "hiddenModels": [],
  "isAdmin": false,
  "providers": [{ "id": "openai", "keyHint": "a1b2", "baseUrl": null }]
}
```

## `GET /api/models`

Los modelos de todas las claves de la persona. `failed`: proveedores que no respondieron a tiempo.

```json
{
  "models": [
    {
      "id": "openai:gpt-5",
      "name": "gpt-5",
      "source": "openai",
      "tools": true,
      "free": false
    }
  ],
  "failed": []
}
```

## `POST /api/chat`

Responde un mensaje en streaming, en el formato del AI SDK que entiende `useChat` (`DefaultChatTransport`). El historial vive en la base de datos: el cliente manda **solo el último mensaje**.

| Campo            | Tipo                                         | Notas                                             |
| ---------------- | -------------------------------------------- | ------------------------------------------------- |
| `id`             | string                                       | La conversación; si no existe, se crea            |
| `message`        | UIMessage                                    | El mensaje nuevo (o el que reemplaza, con `edit`) |
| `trigger`        | `"submit-message"` \| `"regenerate-message"` | Por defecto `submit-message`                      |
| `model`          | string                                       | `"<proveedor>:<modelo>"`, p. ej. `openai:gpt-5`   |
| `effort`         | `"low"` \| `"medium"` \| `"high"`            | Razonamiento, si el modelo lo admite              |
| `voice`          | boolean                                      | Respuesta corta en texto plano                    |
| `projectId`      | uuid                                         | Solo al crear la conversación                     |
| `skillId`        | uuid                                         | La skill pedida con `/comando`                    |
| `tools`          | boolean                                      | El modelo sabe usar herramientas                  |
| `permissionMode` | `"manual"` \| `"auto"`                       | Solo al crear la conversación                     |
| `edit`           | boolean                                      | `message` reemplaza a uno que ya existe           |

La respuesta guarda la pregunta y la respuesta, registra el uso y, cuando toca, reescribe la memoria del proyecto y de la persona. Los metadatos del mensaje traen `model`, `usage`, `cost`, `firstTokenMs`, `durationMs`, `tokensPerSecond` y, si aplica, `versions` y `spendWarning`.

## `POST /api/battle`

La respuesta de **un** modelo en la batalla, en streaming y **sin guardar**. Sin herramientas, proyectos ni memoria.

```json
{
  "model": "openai:gpt-5",
  "prompt": "Explica…",
  "webMode": false,
  "instructions": ""
}
```

## `POST /api/title`

Escribe el nombre de una conversación nueva, como **texto por partes** (`text/plain`), y lo guarda al terminar.

```json
{ "chatId": "…", "model": "openai:gpt-5" }
```

## `POST /api/speech`

Lee un texto con una voz de la nube y devuelve el `audio/mpeg` en streaming.

```json
{ "voice": "openai:alloy", "text": "Hola, soy May-O." }
```

`voice` es `openai:<voz>` o `elevenlabs:<id>`; la persona necesita la clave de ese proveedor.

## `POST /api/projects/:id/files`

Sube un documento (PDF o texto) a un proyecto. `multipart/form-data` con el campo `file`. Responde en cuanto está guardado; la lectura (texto → trozos → embeddings) sigue en segundo plano y termina en `ready` o `error` en `project_files`.

```json
{}                                   // 200: subido
{ "error": "“x.zip” no es PDF ni texto." }   // 400
```

## Datos de la cuenta

Lo que en la web eran server actions. Cada ruta responde lo mismo que su
action: listas y objetos, `null` si no existe, o un `ActionResult`
(`{ error?, warning?, message?, info?, fields?, redirect? }`) con status 200.
Los formularios llegan como el formulario de la web (texto; checkbox marcado =
`"on"` o `true`).

| Ruta                                                                                                                            | Action de la web                                                 |
| ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `GET /api/chats` · `POST /api/chats` · `DELETE /api/chats`                                                                      | getChats · createChat (`{ ok }`) · deleteChats                   |
| `GET /api/chats/archived` · `GET /api/chats/search?q=`                                                                          | getArchivedChats · searchChats                                   |
| `GET /api/chats/export` · `POST /api/chats/import`                                                                              | exportChats · importChats (`{ chats }`)                          |
| `GET/PATCH/DELETE /api/chats/:id`                                                                                               | getChat · renameChat (`{ title }`) · deleteChat                  |
| `GET/POST /api/chats/:id/messages`                                                                                              | getMessages · saveMessage (`{ message }`)                        |
| `POST /api/chats/:id/pin` · `/archive`                                                                                          | pinChat · archiveChat (`{ value }`)                              |
| `POST /api/chats/:id/move` · `/permission` · `/rewind`                                                                          | moveChatToProject · setPermissionMode · rewindChat               |
| `DELETE /api/chats/:id/last-answer`                                                                                             | deleteLastAnswer                                                 |
| `GET/POST/DELETE /api/chats/:id/share`                                                                                          | getChatShare (`{ shareId }`) · shareChat · unshareChat           |
| `POST /api/chats/browser-turn` · `/browser-turn/finish`                                                                         | prepareBrowserTurn · finishBrowserTurn                           |
| `GET /api/shared/:shareId` (pública)                                                                                            | getSharedChat (un chat o una copia de Work: `kind: "work"`)      |
| `GET /api/work-shares`                                                                                                          | `{ threadIds }`: las de Work que se comparten (escritorio)       |
| `GET/PUT/DELETE /api/work-shares/:threadId`                                                                                     | getWorkShare · shareWorkThread · unshareWorkThread               |
| `GET/POST /api/projects` · `GET /api/projects/names`                                                                            | getProjects · createProject (`{ id }`) · getProjectList          |
| `GET/PATCH/DELETE /api/projects/:id` · `PATCH /api/projects/:id/memory`                                                         | getProject · updateProject · deleteProject · updateProjectMemory |
| `GET /api/projects/:id/chats` · `/files` · `DELETE /api/projects/files/:fileId`                                                 | getProjectChats · getProjectFiles · deleteProjectFile            |
| `GET/PUT /api/projects/:id/skills`                                                                                              | getProjectSkills · setProjectSkills (`{ skillIds }`)             |
| `GET /api/skills` (con `fileCount`, `hubRef`) · `/api/skills/commands`                                                          | getSkills · getSkillCommands                                     |
| `GET /api/skills/hub` · `POST /api/skills/hub/browse` · `/review` (`{ source }`)                                                | getHubSkills · browseHubSkills · reviewHubSkill                  |
| `POST /api/skills/hub/install` (`{ source, commit, digest, accept }`) · `DELETE /api/skills/hub/:id`                            | installHubSkill · removeHubSkill                                 |
| `GET/POST /api/plugins` · `GET /api/plugins/review` · `GET /api/plugins/:slug`                                                  | getPlugins · savePlugin · getReviewQueue · getPlugin             |
| `DELETE /api/plugins/:id` · `POST /api/plugins/:id/submit` · `/review`                                                          | deletePlugin · submitPlugin · reviewPlugin                       |
| `POST/DELETE /api/plugins/:id/install`                                                                                          | installPlugin (`{ secrets }`) · uninstallPlugin                  |
| `GET /api/connectors` · `GET/POST /api/connections`                                                                             | getConnectors · getConnections · saveConnection                  |
| `POST /api/connections/catalog/:catalogId` · `/:id/reconnect` · `/:id/test`                                                     | connectCatalog · reconnectConnection · testConnection            |
| `PATCH /api/connections/:id/enabled` · `/approval` · `DELETE /api/connections/:id`                                              | toggleConnection · setConnectionApproval · deleteConnection      |
| `GET/POST /api/tool-permissions` · `DELETE /api/tool-permissions/:tool`                                                         | getToolPermissions · allowTool · revokeToolPermission            |
| `PATCH /api/profile/name` · `/username` · `/preferences` · `/memory` · `/hidden-models` · `/model-filter` · `/model-visibility` | los update* de Configuración                                     |
| `PUT/DELETE /api/provider-keys/:provider`                                                                                       | saveProviderKey · removeProviderKey                              |
| `GET/PUT /api/spend-limits` · `DELETE /api/spend-limits/:scope`                                                                 | getSpendLimits · saveSpendLimit · removeSpendLimit               |
| `GET /api/usage` · `/api/sent-files` · `/api/voices`                                                                            | getUsage · getSentFiles · getCloudVoices                         |
| `GET /api/usage/work`                                                                                                           | getWorkUsage (lo sumado de Work: `{ answers, …Tokens, cost }`)   |
| `GET/POST /api/routines` · `PUT/DELETE /api/routines/:id`                                                                       | rutinas de voz del escritorio                                    |

### Conectores con inicio de sesión (OAuth)

`connectCatalog`, `reconnect` y `save` aceptan el encabezado `x-app-return`
(un esquema de la app o una dirección de `ALLOWED_ORIGINS`). Si responden
`redirect`, el cliente abre esa página; el servicio vuelve a
`GET /api/mcp/oauth/callback` (pública, en `PUBLIC_URL`), que reenvía `code` y
`state` a `x-app-return`, y el cliente termina con `POST /api/mcp/oauth/finish`
(`{ code, state }` → `{ connected }` o 400 `{ error }`). Sin `x-app-return`
válido, el callback responde 400 "No sabemos a dónde volver".

| Cliente    | `x-app-return`                                                          |
| ---------- | ----------------------------------------------------------------------- |
| Web        | `https://may-o.vercel.app/api/mcp/oauth/callback`                       |
| Escritorio | `http://127.0.0.1:47831/api/mcp/oauth/callback`                         |
| Teléfono   | `mayo://mcp-oauth` (Expo Go, solo server local: `exp://…/--/mcp-oauth`) |

## Sesión (`/api/auth`, públicas)

| Ruta                             | Qué hace                                                                                                  |
| -------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `POST /api/auth/sign-in`         | `{ email, password }` → `{ session }` o `{ error, fields }`                                               |
| `POST /api/auth/sign-up`         | `{ fullName, email, password, acceptTerms }` → `{ session }`, `{ info }` (confirmar correo) o `{ error }` |
| `POST /api/auth/refresh`         | `{ refreshToken }` → `{ session }`, o 401 `{ error }`                                                     |
| `POST /api/auth/sign-out`        | Con el Bearer de la sesión que se cierra                                                                  |
| `GET /api/auth/google?returnTo=` | Abre Google; `returnTo` es un origen de `ALLOWED_ORIGINS` o un esquema de la app                          |
| `GET /api/auth/callback`         | Vuelta de Google: redirige a `returnTo#access_token=…&refresh_token=…&expires_at=…` (o `#error=google`)   |

`session` = `{ accessToken, refreshToken, expiresAt (segundos), user: { id, email } }`.

Google vuelve siempre a `<PUBLIC_URL>/api/auth/callback` (debe estar en
Supabase → Redirect URLs); de ahí el servidor redirige al `returnTo` de cada
cliente: la web a `https://may-o.vercel.app/auth/callback`, el escritorio y el
teléfono a `mayo://auth/callback` (Expo Go, solo con server local:
`exp://…/--/auth/callback`). El
verificador PKCE viaja en la cookie `mayo_oauth` (10 min, solo en la ruta del
callback), así que la ida y la vuelta deben pasar por el mismo navegador.

## Work del escritorio

| Ruta                             | Qué hace                                                                                                         |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `POST /api/models/check`         | `{ model }` → `{ source, modelId, spendWarning }` o `{ error }`                                                  |
| `POST /api/models/stream`        | `{ model, options }` (opciones de una llamada del AI SDK) → NDJSON con cada parte del stream (`libs/ai/wire.ts`) |
| `POST /api/usage`                | `{ model, usage, cost }` de una respuesta                                                                        |
| `GET /api/skills/chat?skillId=`  | `{ available, forced }` con instrucciones y archivos de apoyo (`files: [{ path, content }]`)                     |
| `GET /api/connections/tools`     | Las conexiones activas con sus herramientas, sin claves                                                          |
| `POST /api/connections/:id/call` | `{ tool, input }` → el resultado (502 con el motivo si falla)                                                    |

---

## Probar con curl

```bash
TOKEN="<access_token>"

curl http://127.0.0.1:4000/api/health
curl https://may-o-server.vercel.app/api/health
curl -H "Authorization: Bearer $TOKEN" http://127.0.0.1:4000/api/models

curl -N -X POST http://127.0.0.1:4000/api/title \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"chatId":"<id>","model":"openrouter:openrouter/free"}'
```

El `access_token` sale de `POST /api/auth/sign-in` (`session.accessToken`).
