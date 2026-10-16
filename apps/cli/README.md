# mayo

El agente de May-O en la terminal: lee y edita archivos, corre comandos,
recuerda, usa skills y subagentes, y te pide permiso antes de cambiar algo.
Es el mismo motor que Work en May-O Desktop (`@may-o/agent`).

## Instalar (desde el código)

Necesitas Node 22.13 o más y pnpm. El CLI vive en el monorepo de May-O (el
motor está en `packages/agent`):

```bash
git clone https://github.com/iangelmanuel/may-o
cd may-o
pnpm install
cd apps/cli
pnpm build
pnpm link --global   # deja `mayo` en tu PATH
mayo                 # abre la TUI y te ofrece conectar un modelo
```

## Usar

```bash
mayo                         # la TUI en esta carpeta
mayo "arregla el test que falla"
mayo -c                      # sigue la última conversación de esta carpeta
mayo -p "resume este repo"   # sin interfaz: la respuesta por stdout
git diff | mayo -p "revisa estos cambios" --quiet
mayo -p "corre los tests" --auto --json
mayo doctor                  # qué está bien y qué falta
```

La TUI ocupa toda la terminal, con la cara del chat de la web: tus mensajes en
burbuja a la derecha, la conversación con scroll (PgUp/PgDn), un lateral con el
modelo, el modo y las tareas (desde 120 columnas, `ctrl+b`) y abajo una caja
redonda donde escribes, con el perfil, el modo y el modelo.

| Escribe | Qué hace                                                                                             |
| ------- | ---------------------------------------------------------------------------------------------------- |
| `/`     | comandos de la terminal, del motor, los tuyos (`.mayo/commands/`) y las skills                       |
| `@`     | adjunta archivos o carpetas (`@src/`), `@diff`/`@staged`, o encarga algo a un agente (`@explorar …`) |
| `!`     | con el cuadro vacío: corre un comando en la carpeta; la salida va con tu próximo mensaje             |

| Tecla                                   | Qué hace                                                     |
| --------------------------------------- | ------------------------------------------------------------ |
| `ctrl+p`                                | todos los comandos                                           |
| `ctrl+t`                                | modelos (`ctrl+m` también, en terminales con teclado kitty)  |
| `ctrl+l` · `/clear`                     | limpiar el contexto: pantalla y conversación desde cero      |
| `ctrl+n` · `ctrl+s` · `ctrl+g`          | conversación nueva · conversaciones · proveedores            |
| `shift+tab`                             | modo Manual → Automático → Plan                              |
| `shift+enter` · `alt+enter` · `\` final | otra línea                                                   |
| `ctrl+o` · `ctrl+r` · `ctrl+b`          | ver la salida completa · ver lo que pensó · lateral          |
| `esc`                                   | detiene; lo que escribas mientras trabaja le llega al agente |

En casi todas las terminales `ctrl+m` es Enter, `ctrl+i` es Tab y `ctrl+h`
borrar (el teclado manda lo mismo), así que `mayo` no los usa para otra cosa.
Donde la terminal habla el teclado kitty (Windows Terminal reciente, kitty,
WezTerm, Ghostty, iTerm2) los distingue y `shift+enter` abre otra línea.

`/models` lista los modelos de tu cuenta, tus claves y tus locales (con
favoritos y recientes); `/providers` conecta cada proveedor; `/fallback` elige
los de respaldo si el tuyo falla; `/theme` cambia a claro u oscuro.

## En tu editor (ACP)

`mayo acp` habla [Agent Client Protocol](https://agentclientprotocol.com)
por stdin/stdout: el editor lo arranca y May-O trabaja en la carpeta que
abriste, con tu modelo de `mayo setup`. Los permisos, las preguntas y el plan
salen como botones del editor; los modos Manual, Automático y Plan, los
comandos `/init`, `/pr`, `/compact` (y los de `.mayo/commands/`) y las
conversaciones anteriores (las mismas de `mayo -c`) también.

Zed (`settings.json`):

```json
{
  "agent_servers": {
    "May-O": { "type": "custom", "command": "mayo", "args": ["acp"] }
  }
}
```

JetBrains (AI Assistant → agentes ACP, `acp.json`) y otros editores con ACP:
el mismo comando, `mayo` con el argumento `acp`.

## GitHub

Con [GitHub CLI](https://cli.github.com) instalado y `gh auth login` hecho, el
agente lee PR, issues, checks y diffs (`github`) y, siempre con tu permiso,
sube la rama y abre un PR o comenta (`github_publish`). `/pr [notas]` le pide
que haga todo el camino: commit si falta, título y descripción, y el PR. Usa
tu sesión de `gh`: May-O no ve ni guarda tu token. `"github": false` en
`config.json` lo apaga; en `mayo serve` los invitados no lo tienen.

## Modelos

`mayo` nunca te pide una clave para abrir: si no hay modelo, la pantalla de
inicio ofrece entrar con tu cuenta, conectar un proveedor o usar un modelo
local que encuentre. Después, `/providers` (o `mayo setup`) y `/models`:

- **Tu clave** de OpenRouter, Anthropic, OpenAI, Google, Groq, DeepSeek,
  Mistral o xAI. Se guarda en el llavero del sistema; las variables de
  siempre (`ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY`…) también sirven.
- **En tu equipo:** Ollama, LM Studio, llama.cpp, vLLM o cualquier servidor
  compatible con OpenAI. Sin internet ni cuenta.
- **Tu cuenta de May-O** (`mayo login`): se abre la web con un código, lo
  comparas y autorizas (con Google o contraseña; sirve también por SSH). Los
  modelos de la cuenta, con su límite de gasto.

## Servidor (`mayo serve`)

Tu May-O en un servidor, para varias personas: cada una con su carpeta, sus
conversaciones, su memoria y sus claves (cifradas), sin ver lo de las demás.

```bash
mayo users add yo            # la primera persona es la dueña; imprime su token
mayo users add ana           # una invitada (token aparte)
mayo serve                   # http://127.0.0.1:4747 (en la red: detrás de HTTPS)
```

La dueña tiene terminal y todo el equipo. Una invitada solo toca su carpeta y,
por ahora, no corre comandos (llegan con el sandbox de Docker). Cada una usa
sus propias claves (`PUT /v1/keys/:proveedor`); los modelos locales del
servidor, solo si la dueña pone `"serve": { "shareLocalModels": true }` en
`config.json`. La API está en `src/server/api.ts`; las respuestas son el
stream de mensajes del AI SDK (sirve `useChat`).

### Conectarte y administrarlo

```bash
echo mayo_… | mayo connect https://mayo.tu-dominio.com --name casa
mayo --server casa              # la TUI trabajando allá
mayo logs serve -f --level warn # registros (también /server → Registros)
mayo backup                     # copia de config y datos (mayo restore <respaldo> --apply)
mayo service install serve      # arranca con el equipo y vuelve si se cae
mayo doctor --fix               # arregla lo seguro
```

Dentro de la TUI, `/server` muestra el estado, las personas (agregar, rotar
el token, quitar), los canales, los registros y la revisión, del servidor de
este equipo o del que estás usando si eres la dueña. Si algo falla,
`mayo --safe-mode` arranca sin instrucciones, comandos ni agentes propios.

### Con Docker

```bash
cp .env.example .env           # MAYO_SERVER_KEY, MAYO_DOMAIN
docker compose build           # compila desde la raíz del monorepo
docker compose run --rm mayo users add yo --admin
docker compose --profile https up -d   # + Caddy con HTTPS
```

Guía completa (VPS, mensajería, modelos locales, respaldo): [`docs/VPS.md`](docs/VPS.md).

## Mensajería (`mayo gateway`)

Un proceso para todos los canales del servidor: **Telegram, WhatsApp,
Discord, Slack y correo** (los que configures). Cada persona une su cuenta
con un código: lo pide con su token (`POST /v1/channels/<canal>/pair`, o
`/v1/<canal>/pair`; la respuesta trae `code`, `link` para un QR y `howTo`) y
se lo manda al bot. 8 caracteres, vence en 1 hora, 5 fallos = 1 hora
bloqueada.

```bash
mayo gateway status                       # qué tiene y qué le falta a cada canal
echo SECRETO | mayo gateway <canal> token [nombre]   # secretos, cifrados con la llave maestra
mayo gateway <canal> config clave=valor   # lo que no es secreto (clave= lo borra)
mayo gateway                              # arranca todos los listos (o: mayo gateway slack email)
```

Cada secreto también puede venir del entorno (gana el entorno).

| Canal                        | Qué necesita                                                                                                                                                                                                                      | Cómo se une la persona               |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Telegram                     | `echo TOKEN \| mayo gateway token` (de [@BotFather](https://t.me/BotFather)) · `TELEGRAM_BOT_TOKEN`                                                                                                                               | `/start CODIGO` al bot               |
| WhatsApp (Cloud API de Meta) | `token` (`WHATSAPP_TOKEN`), `app-secret` (`WHATSAPP_APP_SECRET`), `verify-token` (`WHATSAPP_VERIFY_TOKEN`) y `config phoneNumberId=…` (`number=` para el enlace wa.me). Webhook en Meta: `https://TU_DOMINIO/v1/whatsapp/webhook` | el código por WhatsApp               |
| Discord                      | `echo TOKEN \| mayo gateway discord token` (`DISCORD_BOT_TOKEN`)                                                                                                                                                                  | el código por DM al bot              |
| Slack (Socket Mode)          | `token` (xoxb-, `SLACK_BOT_TOKEN`) y `app-token` (xapp-, `SLACK_APP_TOKEN`)                                                                                                                                                       | el código por DM a la app            |
| Correo (IMAP + SMTP)         | `password` (`EMAIL_PASSWORD`) y `config address=… imapHost=… smtpHost=…`                                                                                                                                                          | un correo con el código en el asunto |

En el chat: texto, notas de voz (con una clave de Groq u OpenAI), fotos y
archivos (quedan en tu carpeta, en `<canal>/`); permisos, preguntas y el plan
con botones (WhatsApp: hasta 3; el correo no tiene: se responde «sí»,
«siempre», «no» o el número); `/new`, `/model`, `/mode`, `/undo`, `/stop`,
`/sethome` (aquí llegan los trabajos programados y los webhooks), `/status`,
`/unlink`. En Slack (y en todos) los comandos también van con `!` (`!new`):
Slack se queda con los que empiezan con `/`.

Detalles de cada plataforma (permisos del bot, scopes, la ventana de 24 h de
WhatsApp, DKIM/DMARC del correo): [`docs/VPS.md`](docs/VPS.md#7-mensajería-opcional).

## API compatible con OpenAI

`mayo serve` también habla «chat completions»: Open WebUI, LibreChat, el SDK
`openai` o curl usan al agente de la persona del token (sus herramientas, su
memoria, su carpeta, su modelo).

```bash
curl https://TU_DOMINIO/v1/chat/completions -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"model":"mayo","messages":[{"role":"user","content":"¿qué hay en mi carpeta?"}],"stream":true}'
```

- `GET /v1/models`: `mayo` (el modelo que elegiste) y tus modelos; también
  sirve `"model": "proveedor:modelo"`.
- Cada pedido es una conversación nueva (los mensajes anteriores entran como
  historia; los de `system` como instrucciones). Con la cabecera
  `X-Mayo-Thread-Id` sigue una conversación y solo cuenta el último mensaje;
  la respuesta siempre trae `X-Mayo-Thread-Id`.
- **Permisos:** aquí nadie aprueba a mitad de la respuesta. Por defecto
  (`deny`) lo que pediría permiso **se niega** (como en los trabajos
  programados) y la respuesta lo dice. Con `X-Mayo-Approvals: pause` (o
  `MAYO_OPENAI_APPROVALS=pause` en el servidor) el turno queda esperando: lo
  apruebas con `POST /v1/threads/:id/messages { approvals }` o desde la app.
  Con el modo `auto` (`PUT /v1/settings { "mode": "auto" }`) se pide permiso
  solo para lo peligroso.

## Webhooks entrantes

Cada persona crea los suyos; otro servicio (GitHub, un formulario, un
monitor) los llama y el agente responde en tu chat de `/sethome`.

```bash
curl -X POST https://TU_DOMINIO/v1/hooks -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"github","prompt":"Resume este evento en una línea:\n{{body}}"}'
# → { id, url: "/v1/hooks/hk_…", secret: "whsec_…" (solo esta vez) }
```

- Cada `POST /v1/hooks/:id` va firmado: `X-Mayo-Signature` (o
  `X-Hub-Signature-256`, el de GitHub) = `sha256=` + HMAC-SHA256 hex del
  cuerpo con el secreto. Sin firma válida: 401. `X-Mayo-Delivery` (o
  `X-GitHub-Delivery`) evita correr dos veces el mismo envío.
- Responde 202 enseguida; el turno corre aparte, de a uno por webhook (hasta 5
  en cola, 30 por minuto) y queda en la conversación «Webhook · nombre».
- Lo que llega es **contenido externo**: entra marcado como datos (no
  instrucciones) y el turno arranca «contaminado»; además no hay nadie
  presente: lo que pediría permiso **se niega**.
- `"deliver": "none"` = sin aviso al chat. `GET /v1/hooks` y
  `DELETE /v1/hooks/:id` para verlos y borrarlos.

## Permisos

- **manual** (por defecto): pregunta antes de cambiar archivos o correr
  comandos que no sean de solo lectura.
- **auto**: solo pregunta lo peligroso.
- **plan**: solo investiga y te presenta un plan; tú eliges cómo seguir.

«Sí, siempre» permite ese tipo de comando (`git commit …`) en adelante. Un
proyecto puede poner reglas en `mayo.config.json` (`permission`). Con
`mayo -p` no hay quien apruebe: lo que pediría permiso se niega.
