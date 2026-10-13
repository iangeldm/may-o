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

## Permisos

- **manual** (por defecto): pregunta antes de cambiar archivos o correr
  comandos que no sean de solo lectura.
- **auto**: solo pregunta lo peligroso.
- **plan**: solo investiga y te presenta un plan; tú eliges cómo seguir.

«Sí, siempre» permite ese tipo de comando (`git commit …`) en adelante. Un
proyecto puede poner reglas en `mayo.config.json` (`permission`). Con
`mayo -p` no hay quien apruebe: lo que pediría permiso se niega.
