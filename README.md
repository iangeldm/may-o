# mayo

El agente de May-O en la terminal: lee y edita archivos, corre comandos,
recuerda, usa skills y subagentes, y te pide permiso antes de cambiar algo.
Es el mismo motor que Work en May-O Desktop (`@may-o/agent`).

## Instalar (desde el código)

Necesitas Node 22.13 o más y pnpm. `may-o-agent` tiene que estar al lado:

```bash
git clone https://github.com/iangelmanuel/may-o-agent
git clone https://github.com/iangelmanuel/may-o-cli
cd may-o-cli
pnpm install
pnpm build
pnpm link --global   # deja `mayo` en tu PATH
mayo setup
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

En la TUI: `/help`, `/model`, `/mode manual|auto|plan`, `/undo`,
`/sessions`, `/resume`, `/init`, `/compact`; `@archivo` adjunta un archivo
(Tab completa); Esc detiene; lo que escribas mientras trabaja le llega al
agente.

## Modelos

`mayo setup` elige de dónde sale el modelo:

- **Tu clave** de OpenRouter, Anthropic, OpenAI, Google, Groq, DeepSeek,
  Mistral o xAI. Se guarda en el llavero del sistema; las variables de
  siempre (`ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY`…) también sirven.
- **En tu equipo:** Ollama, LM Studio, llama.cpp, vLLM o cualquier servidor
  compatible con OpenAI. Sin internet ni cuenta.
- **Tu cuenta de May-O** (`mayo login`, correo y contraseña): los modelos de
  la cuenta, con su límite de gasto.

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

### Con Docker

```bash
cp .env.example .env           # MAYO_SERVER_KEY, MAYO_DOMAIN
docker compose build           # usa ../may-o-agent (o MAYO_AGENT en .env)
docker compose run --rm mayo users add yo --admin
docker compose --profile https up -d   # + Caddy con HTTPS
```

Guía completa (VPS, Telegram, modelos locales, respaldo): [`docs/VPS.md`](docs/VPS.md).

## Telegram (`mayo gateway`)

Un bot por servidor; cada persona une su Telegram con un código.

1. En Telegram, [@BotFather](https://t.me/BotFather) → `/newbot` → copia el token.
2. `echo TOKEN | mayo gateway token` (queda cifrado) y `mayo gateway`.
3. Cada persona pide su código (`POST /v1/telegram/pair`, con su token) y le
   escribe `/start CODIGO` al bot (o abre el enlace que viene con el código).

En el chat: texto, notas de voz (con una clave de Groq u OpenAI), fotos y
archivos (quedan en tu carpeta); permisos y preguntas con botones; `/new`,
`/model`, `/mode`, `/undo`, `/stop`, `/sethome` (aquí llegan los trabajos
programados), `/status`, `/unlink`.

## Permisos

- **manual** (por defecto): pregunta antes de cambiar archivos o correr
  comandos que no sean de solo lectura.
- **auto**: solo pregunta lo peligroso.
- **plan**: solo investiga y te presenta un plan; tú eliges cómo seguir.

«Sí, siempre» permite ese tipo de comando (`git commit …`) en adelante. Un
proyecto puede poner reglas en `mayo.config.json` (`permission`). Con
`mayo -p` no hay quien apruebe: lo que pediría permiso se niega.
