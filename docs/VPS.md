# Tu May-O en un VPS

`mayo serve` en un servidor tuyo, con Docker y HTTPS, para ti y para quien
invites. Cada persona tiene su carpeta, sus conversaciones, su memoria y sus
claves (cifradas), sin ver lo de las demás. Unos 20 minutos.

## Qué necesitas

- Un VPS con Linux (Ubuntu 24.04 o Debian 12) y 1 GB de RAM (los modelos van
  por API; con Ollama en el mismo servidor, bastante más). Sirven Hetzner,
  DigitalOcean, Oracle Free, etc.
- Un dominio (o subdominio) que puedas apuntar al servidor, para HTTPS.
- Una clave de un proveedor de modelos (OpenRouter, Anthropic, OpenAI…) o un
  modelo local (Ollama) en el mismo servidor.

## 1. Prepara el servidor

```bash
ssh root@TU_IP
# Docker y el plugin de compose (script oficial)
curl -fsSL https://get.docker.com | sh
# Un cortafuegos: SSH, HTTP y HTTPS
ufw allow OpenSSH && ufw allow 80 && ufw allow 443/tcp && ufw allow 443/udp && ufw enable
```

En tu proveedor de DNS crea un registro **A** (y **AAAA** si tienes IPv6) de
`mayo.tudominio.com` a la IP del servidor.

## 2. Baja May-O

```bash
git clone https://github.com/iangelmanuel/may-o-agent
git clone https://github.com/iangelmanuel/may-o-cli
cd may-o-cli
cp .env.example .env
```

Abre `.env` y completa:

- `MAYO_SERVER_KEY`: el resultado de `openssl rand -base64 32`. **Guarda una
  copia fuera del servidor** (en tu gestor de contraseñas): sin ella las
  claves cifradas no se pueden abrir.
- `MAYO_DOMAIN`: `mayo.tudominio.com`.

## 3. Compila y crea a la dueña

```bash
docker compose build
docker compose run --rm mayo users add tu-nombre --admin
```

Copia el token que imprime (`mayo_…`): no se vuelve a mostrar. Si lo pierdes,
`docker compose run --rm mayo users token tu-nombre` te da uno nuevo.

## 4. Enciéndelo con HTTPS

```bash
docker compose --profile https up -d
docker compose ps        # mayo: healthy; caddy: running
curl https://mayo.tudominio.com/v1/health
```

Caddy saca y renueva el certificado solo. La API ya no escucha en la red sin
HTTPS: el puerto 4747 queda en `127.0.0.1` del servidor.

## 5. Tus claves y tu modelo

Cada persona pone las suyas por la API (o desde el escritorio y el teléfono
cuando llegue «Instancia remota»):

```bash
TOKEN=mayo_...
curl -X PUT https://mayo.tudominio.com/v1/keys/openrouter \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"apiKey":"sk-or-..."}'
curl -X PUT https://mayo.tudominio.com/v1/settings \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"model":"openrouter:ID_DEL_MODELO"}'
```

Las claves se guardan cifradas en el volumen y nunca se devuelven.

## 6. Invita a alguien

```bash
docker compose run --rm mayo users add ana
```

Pásale su token por un canal privado. Ana solo toca su carpeta y corre
comandos solo si hay sandbox de Docker (paso 9; con este compose, por defecto
no). Usa sus propias claves; los modelos locales del servidor, solo si los
compartes (paso 8).

## 7. Mensajería (opcional)

`mayo gateway` conecta a la vez los canales que configures: Telegram,
WhatsApp, Discord, Slack y correo. Los secretos se guardan cifrados con la
llave maestra en `/data`, donde los leen tanto `mayo` (el webhook de WhatsApp)
como `gateway`. Fuera de Docker también valen variables de entorno
(`WHATSAPP_TOKEN`, `DISCORD_BOT_TOKEN`, `SLACK_BOT_TOKEN`… ganan sobre lo
guardado); en este compose solo pasa `TELEGRAM_BOT_TOKEN`.

```bash
docker compose run --rm -T mayo gateway status                # qué falta de cada uno
echo SECRETO | docker compose run --rm -T mayo gateway <canal> token [nombre]
docker compose run --rm mayo gateway <canal> config clave=valor
docker compose --profile https --profile gateway up -d          # (el perfil `telegram` es el mismo)
```

Cada persona pide su código (vence en 1 hora) y se lo manda al bot por ese
canal; la respuesta trae `link` (para un QR) y `howTo`:

```bash
curl -X POST https://mayo.tudominio.com/v1/channels/telegram/pair -H "Authorization: Bearer $TOKEN"
# también: /v1/channels/whatsapp/pair, discord, slack, email (o /v1/<canal>/pair)
```

El primer canal que une una persona es su «home» (trabajos programados y
webhooks); `/sethome` lo cambia.

### Telegram

1. [@BotFather](https://t.me/BotFather) → `/newbot` → copia el token.
2. `TELEGRAM_BOT_TOKEN` en `.env`, o `echo TOKEN | docker compose run --rm -T mayo gateway token`.
3. La persona le escribe `/start CODIGO` al bot (o abre `link`).

### WhatsApp (Cloud API oficial de Meta)

Nada de WhatsApp Web ni Baileys: la API oficial, con webhook. Necesitas el
dominio con HTTPS (paso 4).

1. En [developers.facebook.com](https://developers.facebook.com/apps) crea una
   app de tipo «Business» y agrégale **WhatsApp**. Anota el **Phone number ID**
   (WhatsApp > API Setup) y crea un **token permanente** (un usuario del
   sistema en Business Settings con `whatsapp_business_messaging`).
2. En la app: _App settings > Basic_ → **App secret**.
3. Guarda todo (el `verify-token` lo inventas tú, 12+ caracteres):
   ```bash
   echo TOKEN | docker compose run --rm -T mayo gateway whatsapp token
   echo APP_SECRET | docker compose run --rm -T mayo gateway whatsapp token app-secret
   echo UNA_FRASE_LARGA | docker compose run --rm -T mayo gateway whatsapp token verify-token
   docker compose run --rm mayo gateway whatsapp config phoneNumberId=123456789 number=573001234567
   ```
4. En WhatsApp > Configuration > Webhook: URL
   `https://mayo.tudominio.com/v1/whatsapp/webhook`, el mismo _verify token_,
   y suscríbete a **messages**.

`mayo serve` comprueba la firma `X-Hub-Signature-256` de cada aviso y lo deja
en `gateway.db`; el gateway lo atiende y responde por la Graph API. Límites de
WhatsApp: 3 botones por mensaje (lo demás va con números), no se editan
mensajes (no hay línea de progreso) y solo puedes escribirle a alguien dentro
de las **24 h** desde su último mensaje: un trabajo programado fuera de esa
ventana no llega por WhatsApp (queda en su conversación).

### Discord

1. [Developer Portal](https://discord.com/developers/applications) → New
   Application → **Bot** → Reset Token y cópialo. No hace falta ningún intent
   privilegiado (solo se leen mensajes directos).
2. `echo TOKEN | docker compose run --rm -T mayo gateway discord token`.
3. Para escribirle por DM, la persona tiene que compartir un servidor con el
   bot: invítalo con OAuth2 > URL Generator (scope `bot`) a un servidor
   tuyo, o actívalo como «User Install».
4. La persona le manda el código por mensaje directo. Botones = components.

Sin URL pública: el gateway abre el WebSocket de Discord.

### Slack (Socket Mode)

1. [api.slack.com/apps](https://api.slack.com/apps) → Create New App → From
   scratch.
2. **Socket Mode**: actívalo y crea un App-Level Token con
   `connections:write` (xapp-…).
3. **OAuth & Permissions** → Bot Token Scopes: `chat:write`, `im:history`,
   `im:read`, `files:read`, `users:read`. Instala la app y copia el Bot User
   OAuth Token (xoxb-…).
4. **Event Subscriptions** → activa y suscribe el bot a `message.im`.
   **Interactivity & Shortcuts** → actívalo (para los botones). **App Home** →
   marca «Allow users to send Slash commands and messages from the messages tab».
5. Guarda los dos:
   ```bash
   echo xoxb-… | docker compose run --rm -T mayo gateway slack token
   echo xapp-… | docker compose run --rm -T mayo gateway slack token app-token
   ```

Sin URL pública (Socket Mode). Slack se queda con lo que empieza con `/`:
en Slack los comandos van con `!` (`!new`, `!status`, `!sethome`).

### Correo (IMAP + SMTP)

Un buzón propio para el agente (no el tuyo personal). Con Gmail o Fastmail,
una **contraseña de aplicación**.

```bash
docker compose run --rm mayo gateway email config address=mayo@tudominio.com \
  imapHost=imap.gmail.com smtpHost=smtp.gmail.com authServId=mx.google.com
echo CONTRASEÑA | docker compose run --rm -T mayo gateway email token
```

Puertos por defecto: IMAP 993 y SMTP 465 con TLS (`smtpPort=587
smtpSecure=false` para STARTTLS). Se revisa con IDLE y cada `pollSeconds`
(60).

- El «De:» de un correo se falsifica fácil: solo cuentan los correos que tu
  servidor de correo marcó con **DKIM o DMARC válidos** del dominio del
  remitente (cabecera `Authentication-Results`). Pon `authServId` (el nombre
  de tu servidor en esa cabecera: `mx.google.com` en Gmail) para que solo
  cuenten sus líneas. `trustUnauthenticated=true` lo apaga (no lo hagas).
- A los desconocidos no se les contesta; las respuestas automáticas
  (`Auto-Submitted`, listas) se ignoran.
- Sin botones: los permisos se responden con «sí», «siempre» o «no» en la
  primera línea; lo citado no cuenta. Las respuestas van en el mismo hilo.

## 7b. API compatible con OpenAI y webhooks

Ya vienen en `mayo serve`, con el token de cada persona (ver el README):

- `POST /v1/chat/completions` (con y sin `stream`) y `GET /v1/models`: para
  Open WebUI, LibreChat o el SDK `openai` con `baseURL:
https://mayo.tudominio.com/v1` y el token de la persona como API key. Lo que
  pediría permiso se niega (`X-Mayo-Approvals: pause` para dejarlo esperando).
- `POST /v1/hooks` crea un webhook (`url` + `secret`, una vez); otro servicio
  llama `POST /v1/hooks/:id` firmado con HMAC-SHA256 (`X-Mayo-Signature` o el
  `X-Hub-Signature-256` de GitHub) y el resultado llega a tu chat «home». Lo
  que trae entra como contenido externo y sin nadie presente: lo que pediría
  permiso se niega.

## 8. Modelos locales (opcional)

Con Ollama en el mismo servidor (fuera de Docker), el contenedor lo ve en
`host.docker.internal`. Haz que Ollama escuche en la red de Docker
(`OLLAMA_HOST=0.0.0.0` en su servicio; el cortafuegos lo mantiene cerrado
afuera) y en `config.json` del volumen:

```bash
docker compose run --rm -T --entrypoint sh mayo -c 'cat > /data/config.json' <<'EOF'
{
  "local": { "ollama": { "baseUrl": "http://host.docker.internal:11434/v1" } },
  "serve": { "shareLocalModels": false }
}
EOF
docker compose restart mayo
```

`shareLocalModels: true` deja que las invitadas también los usen.

## 9. Terminal para las invitadas (sandbox de Docker, opcional)

Los `sh_*` de una invitada corren en **un contenedor por persona** que solo ve
su carpeta, montada como `/workspace`: usuario sin privilegios,
`--cap-drop ALL`, `no-new-privileges`, raíz de solo lectura con `/tmp` en
memoria, 1 CPU, 1 GB sin swap, 256 procesos, **sin red** y cada comando se mata
(con todo lo que arrancó) al pasar su tiempo. El contenedor se crea con el
primer comando y se borra tras 15 minutos sin uso o al apagar `mayo serve`.
La dueña sigue con su terminal de siempre; las invitadas nunca ven `sys_*` ni
`job_manage`.

Se activa solo si `mayo serve` encuentra el programa `docker` y el servicio
responde; si no, las invitadas siguen sin terminal y `mayo doctor` lo dice
(línea «Sandbox»). En `config.json`:

```json
{
  "serve": {
    "sandbox": {
      "backend": "docker",
      "image": "node:22-bookworm-slim",
      "network": "none",
      "cpus": 1,
      "memory": "1g",
      "pids": 256,
      "idleMinutes": 15
    }
  }
}
```

`backend: "off"` (o `MAYO_SANDBOX=off`) la apaga. `network` acepta `none`,
`bridge` o el nombre de una red tuya (por ejemplo una red interna con un proxy
de salida que solo deja pasar el registro de npm); `host` no se acepta. La
imagen puede ser cualquiera con `sh` y `sleep` (bash si la tiene).

**Lo más simple y seguro:** correr `mayo serve` directamente en el VPS (fuera
de compose, con systemd) junto a Docker, idealmente [Docker sin
root](https://docs.docker.com/engine/security/rootless/). Las carpetas de las
personas son rutas reales del equipo y Docker las monta tal cual.

### Si `mayo serve` corre dentro de compose

El contenedor de `mayo` no tiene Docker y **este compose no le abre el socket**
(a propósito). Si lo quieres, elige una de estas formas sabiendo lo que
cuesta; en las tres, la imagen necesita el cliente `docker` (una línea en el
`Dockerfile`: `COPY --from=docker:27-cli /usr/local/bin/docker /usr/local/bin/docker`)
y los datos deben vivir **en la misma ruta** dentro y fuera (Docker monta la
carpeta de la persona por su ruta en el equipo que corre los contenedores):
cambia el volumen `mayo-data:/data` por `/srv/mayo:/srv/mayo` y pon
`MAYO_HOME=/srv/mayo`.

| Forma                 | Cómo                                                                                                                                             | Riesgo                                                                                                                                                                                                                                                                                                                                                                                                    |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Socket del equipo** | `- /var/run/docker.sock:/var/run/docker.sock` en `mayo` y `group_add: ["<gid del grupo docker>"]`                                                | Quien habla con el socket es **root en el VPS** (puede crear un contenedor privilegiado que monte `/`). La dueña tiene terminal dentro de `mayo`: un comando suyo (o una inyección en su agente que ella apruebe) llega a root. Un proxy del socket (p. ej. `tecnativa/docker-socket-proxy`) recorta la API pero `create`/`exec` siguen siendo poderosos. Solo si confías en todo lo que corre en `mayo`. |
| **Docker-in-Docker**  | un servicio `docker:27-dind` con `privileged: true`, `DOCKER_HOST=tcp://dind:2376` (con TLS) en `mayo` y el mismo `/srv/mayo` montado en los dos | Los contenedores de las invitadas quedan dentro de `dind`, pero `dind` es **privilegiado**: escapar de él es root en el VPS. Algo mejor que el socket (la dueña no controla el Docker del equipo), peor que Sysbox.                                                                                                                                                                                       |
| **Sysbox**            | instalar [Sysbox](https://github.com/nestybox/sysbox) en el VPS y correr un `dind` con `runtime: sysbox-runc` **sin** `privileged`               | El Docker interno corre en un contenedor sin privilegios del equipo (espacio de usuarios propio). Es la opción recomendada dentro de compose; cuesta instalar Sysbox (Linux, no Docker Desktop).                                                                                                                                                                                                          |

Después: `docker compose run --rm mayo doctor` debe mostrar «Sandbox Docker …».

## Día a día

| Qué               | Cómo                                                                                                                      |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Ver los registros | `docker compose logs -f mayo`                                                                                             |
| Personas          | `docker compose run --rm mayo users list` · `users remove ana` · `users token ana`                                        |
| Diagnóstico       | `docker compose run --rm mayo doctor` (el «Modelo» de ahí es el de la terminal; el de cada persona va por `/v1/settings`) |
| Actualizar        | `git -C ../may-o-agent pull && git pull && docker compose build && docker compose up -d`                                  |
| Respaldo          | ver abajo                                                                                                                 |
| Apagar            | `docker compose --profile https --profile telegram down` (los datos quedan)                                               |

### Respaldo

Todo vive en el volumen `mayo-data` (personas, conversaciones, memoria, claves
cifradas). Con el servidor encendido:

```bash
docker run --rm -v may-o-cli_mayo-data:/data:ro -v "$PWD":/backup debian:12-slim \
  tar czf /backup/mayo-$(date +%F).tgz -C /data .
```

Para restaurar, en un volumen vacío: `tar xzf mayo-FECHA.tgz -C /data` con el
mismo comando (sin `:ro`). Necesitas la misma `MAYO_SERVER_KEY`.

## Sin dominio

Deja Caddy afuera (`docker compose up -d`) y entra por un túnel SSH desde tu
equipo: `ssh -N -L 4747:127.0.0.1:4747 root@TU_IP` y usa
`http://127.0.0.1:4747`. Pon `MAYO_TRUST_PROXY=0` en `.env`.

## Seguridad

- El token viaja en cada pedido: **solo por HTTPS** (o el túnel SSH).
- El contenedor corre sin root, sin capacidades, con el sistema de archivos de
  solo lectura salvo `/data` y `/tmp`.
- La dueña tiene terminal **dentro del contenedor** (git, bash), no en el
  servidor. Lo que el agente toque queda en `/data`.
- Las invitadas no tienen terminal salvo con el sandbox (paso 9): un
  contenedor por persona, solo su carpeta, sin red. Este compose no abre el
  socket de Docker.
- 120 pedidos por minuto por persona; 20 tokens fallidos por minuto por IP
  (la IP real gracias a `MAYO_TRUST_PROXY=1` detrás de Caddy).
- Mensajería: solo cuentas unidas con un código (5 fallos = 1 h bloqueada);
  los secretos de cada canal, cifrados con la llave maestra; el webhook de
  WhatsApp exige la firma de Meta y los webhooks entrantes su HMAC.
- `.env` tiene secretos: `chmod 600 .env` y nunca lo subas a un repo.
