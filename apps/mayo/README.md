# mayo (Rust)

El agente de May-O en la terminal, reconstruido en Rust: motor, TUI y
herramientas en un solo binario nativo. **En construcción**: hoy conversa en
streaming con tu proveedor y guarda las conversaciones; todavía no tiene
herramientas. El `mayo` que se publica sigue siendo [`apps/cli`](../cli).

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
| `mayo -p "…"` | Responde y sale. Lee también stdin (`git diff \| mayo -p "revisa"`); `--json` da un evento por línea |
| `mayo providers [set\|remove]` | Estado de cada proveedor; guarda la clave en el llavero tras probarla |
| `mayo models <proveedor>` | Los modelos que ofrece |
| `mayo sessions` | Las conversaciones guardadas de la carpeta |
| `mayo doctor` | Comprueba carpeta de datos, base, llavero, modelo y proveedor |

En la TUI: `/` abre los comandos (`/help` los lista), `Ctrl+B` el panel
lateral, `Esc` detiene el turno, `Alt+Enter` agrega una línea.

Los datos viven en `%APPDATA%\mayo\v2` (o `MAYO_HOME`), aparte de los del
`mayo` de TypeScript.
