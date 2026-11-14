# mayo (Rust)

El agente de May-O en la terminal, reconstruido en Rust: motor, TUI y
herramientas en un solo binario nativo. **En construcción**: hoy conversa en
streaming con tu proveedor, guarda las conversaciones y **actúa en el
equipo**: lee, busca, crea y edita archivos y ejecuta comandos, pidiendo
permiso cuando toca. Cuida lo que toca (lee antes de cambiar, no pisa cambios
ajenos, escribe de forma atómica), compacta la conversación cuando no cabe y
se detiene si da vueltas. Aún no navega ni controla la pantalla. El `mayo` que se
publica sigue siendo [`apps/cli`](../cli).

Diseño y auditoría: [`docs/ARQUITECTURA.md`](./docs/ARQUITECTURA.md). Modelo de seguridad: [`docs/SEGURIDAD.md`](./docs/SEGURIDAD.md).

## Probarlo

Hace falta Rust estable (en Windows, con las Build Tools de C++).

```bash
cd apps/mayo
cargo run --bin mayo -- providers set anthropic --model claude-sonnet-5-5   # pide la clave sin mostrarla
cargo run --bin mayo                      # la TUI
cargo run --bin mayo -- -p "hola"         # sin interfaz
cargo run --bin mayo -- doctor
```

Con un servidor local no hace falta clave:
`mayo -m ollama:qwen3` (otra URL: `mayo providers set ollama --base-url http://equipo:11434/v1`).

| Comando | Qué hace |
| --- | --- |
| `mayo` | La TUI. `-c` sigue la última conversación de la carpeta; `-m proveedor:modelo` elige el modelo |
| `mayo -p "…"` | Responde y sale. Lee también stdin (`git diff \| mayo -p "revisa"`), pero stdin nunca responde a un permiso. Sin nadie para aprobar, lo que pediría permiso se niega: cada negación deja en stderr `mayo: negado <herramienta> <qué>: <motivo> [<reglas>]`. `--json` da un evento por línea (`permission_denied` por negación) y termina con la línea `exit`. Códigos de salida: tabla de abajo |
| `mayo --mode auto` | Deja correr sin preguntar los comandos normales dentro de la carpeta. Borrar y lo peligroso preguntan siempre |
| `mayo providers [set\|remove]` | Estado de cada proveedor; guarda la clave en el llavero tras probarla |
| `mayo models <proveedor>` | Los modelos que ofrece |
| `mayo sessions` | Las conversaciones guardadas de la carpeta |
| `mayo doctor` | Comprueba carpeta de datos, base, llavero, modelo y proveedor |

Códigos de salida de `mayo -p` (`docs/SEGURIDAD.md` §1.8):

| Código | Significado |
| --- | --- |
| 0 | Terminó. También si solo se negó lo que ni con una persona delante se habría hecho (hardline, ruta bloqueada, N0, una regla «no» tuya, falta `allow_private`) |
| 1 | Falló: configuración, mensaje vacío, el motor no arrancó o se perdió, o el modelo falló |
| 2 | Llegó a un tope: pasos, llamadas, tiempo o respuesta cortada (sigue con `mayo -c -p "sigue"`). También los errores de argumentos |
| 3 | Se atascó: el motor paró porque no avanzaba |
| **4** | Terminó, pero se negó algo que **una persona habría podido aprobar** y no había nadie. Solo sustituye a un 0: con 1, 2, 3 o 130 gana ese |
| 130 | Cancelado (Ctrl+C) |

Con `--json`, la última línea es `{"type":"exit","code":…,"reason":…,"finish":…,"denied":…,"denied_by":{…}}`, también cuando falla antes de arrancar el motor (`startup_failed`) o el motor se pierde (`engine_lost`). No sale con un error de argumentos, `--help`, `--version`, un `panic` en release ni una señal: si falta, la salida está incompleta.

En la TUI: `/` abre los comandos (`/help` los lista), `Ctrl+B` el panel
lateral, `Esc` detiene el turno, `Alt+Enter` agrega una línea. `/resume`
continúa un turno que quedó a medias (tope de pasos, corte, cierre) y
`/compact` resume lo viejo de la conversación. Cuando `mayo`
pide permiso: `s` sí esta vez, `a` sí durante la sesión, `n` no.

## Permisos

Leer y escribir dentro de la carpeta de trabajo no pregunta. Preguntan: los
comandos que no son de solo lectura (en modo `manual`, el de serie), escribir
fuera de la carpeta, leer secretos (`.env`, llaves) y, siempre, borrar, matar
procesos y los comandos peligrosos. Nunca se hace, ni con permiso: formatear
discos, borrar la raíz, escribir en `~/.ssh` o tocar los datos de `mayo`.

Reglas propias en `config.toml` (gana la última que coincide; no pueden
quitarle la pregunta a lo peligroso):

```toml
mode = "manual"          # o "auto"
max_steps = 50           # tope de pasos (llamadas al modelo) por turno
max_tool_calls = 300     # tope de llamadas a herramientas por turno
max_continuations = 2    # veces seguidas que sigue sola una respuesta cortada por max_output_tokens (0: nunca)
tool_timeout_secs = 900  # tope de una sola herramienta
# turn_timeout_secs = 3600   # tope del turno entero (sin él, no hay)
# context_window = 200000    # tokens que caben en tu modelo (si no, se estima)
# aux_model = "anthropic:claude-haiku-5-5"   # el que resume al compactar
# auto_compact = false       # no compactar sola la conversación
# verify = false             # no pedir comprobación tras cambiar código

[[permissions]]
permission = "bash"    # herramienta o grupo: bash, edit, write, read, fs_read…
pattern = "git status*"
action = "allow"       # allow | ask | deny

[[permissions]]
permission = "sh_start"
action = "deny"        # negada del todo: ni se le ofrece al modelo
```

## Contexto

`mayo` estima cuánto ocupa la conversación y, antes de que no quepa, la
compacta: primero recorta resultados viejos de herramientas y lecturas que ya
quedaron superadas; si no alcanza, resume lo viejo con el modelo (o con
`aux_model`). Lo que pediste se conserva textual, los mensajes originales
siguen guardados (el agente los consulta con `ctx_recall`) y el resumen se
guarda con la conversación: al reabrirla sigue compactada.

## Proveedores reales

Los adaptadores se prueban contra cada API de verdad, a mano (gasta o
necesita un servidor local):

```bash
ANTHROPIC_API_KEY=… GEMINI_API_KEY=… OPENAI_API_KEY=… \
  cargo test -p mayo-providers --test live -- --ignored --nocapture --test-threads 1

# El agente entero con un modelo real: arreglar un fallo, recordar tras compactar.
MAYO_LIVE_AGENT_MODEL=anthropic:claude-haiku-5-5 ANTHROPIC_API_KEY=… \
  cargo test -p mayo --test live_agent -- --ignored --nocapture --test-threads 1
```

Qué está verificado de verdad, qué con simulaciones y qué falta:
[`docs/VALIDACION.md`](./docs/VALIDACION.md).

Límites por sistema: [`docs/PLATAFORMAS.md`](./docs/PLATAFORMAS.md).

## Rendimiento

Cuánto tarda y cuánto ocupa frente al `mayo` de TypeScript, medido igual en
los dos (arranque, tecla → pantalla, `-p`, memoria, tamaño, búsquedas):
[`docs/PERFORMANCE.md`](./docs/PERFORMANCE.md). El panel se regenera con
`pnpm --filter may-o-mayo bench:panel`, y cada PR que toca `apps/mayo` se
compara con `main` en el CI (job `mayo-bench`).

Los datos viven en `%APPDATA%\mayo\v2` (o `MAYO_HOME`), aparte de los del
`mayo` de TypeScript.
