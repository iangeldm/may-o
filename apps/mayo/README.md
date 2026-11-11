# mayo (Rust)

El agente de May-O en la terminal, reconstruido en Rust: motor, TUI y
herramientas en un solo binario nativo. **En construcción**: hoy conversa en
streaming con tu proveedor, guarda las conversaciones y **actúa en el
equipo**: lee, busca, crea y edita archivos y ejecuta comandos, pidiendo
permiso cuando toca. Aún no navega ni controla la pantalla. El `mayo` que se
publica sigue siendo [`apps/cli`](../cli).

Diseño, auditoría y hoja de ruta: [`docs/ARQUITECTURA.md`](./docs/ARQUITECTURA.md).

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
| `mayo -p "…"` | Responde y sale. Lee también stdin (`git diff \| mayo -p "revisa"`); `--json` da un evento por línea. Sin nadie para aprobar, lo que pediría permiso se niega |
| `mayo --mode auto` | Deja correr sin preguntar los comandos normales dentro de la carpeta. Borrar y lo peligroso preguntan siempre |
| `mayo providers [set\|remove]` | Estado de cada proveedor; guarda la clave en el llavero tras probarla |
| `mayo models <proveedor>` | Los modelos que ofrece |
| `mayo sessions` | Las conversaciones guardadas de la carpeta |
| `mayo doctor` | Comprueba carpeta de datos, base, llavero, modelo y proveedor |

En la TUI: `/` abre los comandos (`/help` los lista), `Ctrl+B` el panel
lateral, `Esc` detiene el turno, `Alt+Enter` agrega una línea. Cuando `mayo`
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
mode = "manual"        # o "auto"
max_steps = 50         # tope de pasos por turno

[[permissions]]
permission = "bash"    # herramienta o grupo: bash, edit, write, read, fs_read…
pattern = "git status*"
action = "allow"       # allow | ask | deny

[[permissions]]
permission = "sh_start"
action = "deny"        # negada del todo: ni se le ofrece al modelo
```

Los datos viven en `%APPDATA%\mayo\v2` (o `MAYO_HOME`), aparte de los del
`mayo` de TypeScript.
