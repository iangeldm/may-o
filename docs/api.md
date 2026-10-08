# API

Todas las rutas cuelgan de `/api`. Las privadas exigen:

```http
Authorization: Bearer <access_token de Supabase>
```

**Errores:** texto plano en español con su código HTTP (igual que la web), por ejemplo `401 Inicia sesión.` o `400 Elige un modelo.`. La excepción es `POST /api/projects/:id/files`, que responde un `ActionResult` en JSON.

| Código | Cuándo                                                                                      |
| ------ | ------------------------------------------------------------------------------------------- |
| `400`  | El cuerpo no pasa la validación, falta una clave de proveedor o se llegó al límite de gasto |
| `401`  | Sin token, o el token no es válido o venció                                                 |
| `404`  | La conversación no existe o es de otra persona; ruta inexistente                            |
| `413`  | El cuerpo o el archivo son demasiado grandes                                                |
| `429`  | Demasiadas peticiones por minuto (`RateLimit` en las cabeceras)                             |
| `502`  | El proveedor de voces falló                                                                 |
| `500`  | Error interno (sin detalles; mira el registro con el `X-Request-Id`)                        |

---

## `GET /api/health`

Pública. Para monitores y para saber si el servidor está arriba.

```json
{ "ok": true, "name": "May-O", "version": "0.1.0" }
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

---

## Probar con curl

```bash
TOKEN="<access_token>"

curl http://127.0.0.1:4000/api/health
curl -H "Authorization: Bearer $TOKEN" http://127.0.0.1:4000/api/models

curl -N -X POST http://127.0.0.1:4000/api/title \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"chatId":"<id>","model":"openrouter:openrouter/free"}'
```

El `access_token` sale de la sesión de Supabase del cliente (`supabase.auth.getSession()`).
