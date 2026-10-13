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

Pásale su token por un canal privado. Ana solo toca su carpeta y, por ahora,
no corre comandos (llega con el sandbox de Docker). Usa sus propias claves;
los modelos locales del servidor, solo si los compartes (paso 8).

## 7. Telegram (opcional)

1. En Telegram, [@BotFather](https://t.me/BotFather) → `/newbot` → copia el token.
2. Ponlo en `.env` como `TELEGRAM_BOT_TOKEN` y:
   ```bash
   docker compose --profile https --profile telegram up -d
   ```
3. Cada persona pide su código y le escribe `/start CODIGO` al bot (o abre el
   enlace que viene en la respuesta):
   ```bash
   curl -X POST https://mayo.tudominio.com/v1/telegram/pair -H "Authorization: Bearer $TOKEN"
   ```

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
- 120 pedidos por minuto por persona; 20 tokens fallidos por minuto por IP
  (la IP real gracias a `MAYO_TRUST_PROXY=1` detrás de Caddy).
- `.env` tiene secretos: `chmod 600 .env` y nunca lo subas a un repo.
