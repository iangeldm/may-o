# Changelog

Formato de [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/);
versiones con [SemVer](https://semver.org/lang/es/).

## [Unreleased]

### Agregado

- **`mayo`**, la TUI con Ink: la conversación con cada herramienta y su
  estado, diffs en color, la lista de tareas, permisos («Sí», «Sí, siempre»
  para un tipo de comando, «No») con la vista previa del cambio, preguntas
  del agente (clarify) y el plan del modo Plan con «Ejecutar en Automático /
  en Manual / Pedir cambios».
- `@archivo` con Tab (adjunta el archivo), `/comandos` con Tab, historial con
  ↑/↓, `\` + Enter para otra línea, pegar texto, encaminar mientras trabaja,
  Esc para detener.
- `/help`, `/new`, `/sessions`, `/resume`, `/model`, `/mode`, `/undo`,
  `/doctor`, `/exit`; `/init`, `/compact`, `/code`, `/assistant` y `/study`
  van al motor.
- **`mayo -p`** sin interfaz: la respuesta por stdout, lo que hace por
  stderr, `--json`, lee de una tubería; lo que pediría permiso se niega.
- **`mayo setup`**: clave propia (al llavero del sistema), servidor local con
  la lista de sus modelos, o la cuenta de May-O. `mayo login` y `mayo logout`.
- **`mayo doctor`**: Node y SQLite, carpeta de datos, llavero, modelo (y si el
  servidor local lo tiene), cuenta, May-O Server, consola, git y Papelera.
- Conversaciones por carpeta en el SQLite del motor; `-c` sigue la última.
