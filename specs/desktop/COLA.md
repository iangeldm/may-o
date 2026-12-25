# Cola de specs del escritorio (`apps/desktop`) — en orden

Specs que faltan escribir, en el orden en que se escriben. Cada entrada es el
texto que se pega para generarlo con `/spec`; al aprobarlo vive en
`specs/desktop/NN-slug.md` y entra en el índice (`specs/README.md`).

Cómo se usa: toma la primera entrada sin marcar cuyo «Espera» ya se cumplió,
pégala, revisa el spec, apruébalo con `/spec-approved` e implementa en
`spec-desktop-NN-slug`. Al terminar, marca aquí `[x]`.

Reglas que valen para todas:

- Lo que también existe en la web se hace primero en `apps/web` y se copia a
  mano (`AGENTS.md` raíz, regla 5); el spec del escritorio solo cubre lo
  propio de Electron.
- Cambios visibles al `[Unreleased]` del `CHANGELOG.md` del escritorio.
- El `desktop/SPEC 01` (adaptador del motor de Rust) está reservado: lo
  ordena `specs/mayo/COLA.md`.

## Etapa A — Confianza

### [ ] 1. SPEC 02 — Aprobación nativa para lo irreversible

```text
/spec desktop SPEC 02 — Diálogo nativo de Electron para pc_power, pc_empty_recycle_bin y pc_close_window, que la página no puede saltarse.

Objetivo: que una página comprometida no pueda apagar el equipo ni vaciar la papelera aunque se salte la aprobación del chat.
Depende de: nada. Espera: la decisión de la persona dueña.
Entra: el proceso principal pide confirmación con `dialog.showMessageBox` antes de ejecutar esas acciones, venga de Work, del chat o de la voz; la aprobación de la página sigue (son dos pasos); tests del proceso principal; e2e con el diálogo simulado.
Fuera: el resto de `pc_*` y `browser_*` (siguen con la aprobación de la página, ya arreglada en 2026-11-11).
Pregunta a resolver: si en voz el diálogo basta o hace falta también confirmar hablando.
```

### [ ] 2. SPEC 03 — Más tests

```text
/spec desktop SPEC 03 — Subir la cobertura del escritorio hasta 0,3 líneas de test por línea de código.

Objetivo: que los cambios grandes (adaptador de Rust, recortes) no rompan Work ni la voz sin que el CI lo diga.
Depende de: nada.
Entra: medir el número actual (último: 0,11 del 2026-10-13) con un script reproducible; tests de `/api/work`, aprobaciones (incluida `desktop-approval.ts`), store SQLite, comandos de voz, palabra de activación, texto hablado y scheduler; e2e de aprobar antes de ejecutar en Work y voz; el número en `apps/desktop/AGENTS.md`.
Fuera: evals con modelo real (las graba la persona dueña).
```

### [ ] 3. SPEC 04 — Sentry

```text
/spec desktop SPEC 04 — Sentry en el proceso principal y en la página, filtrando datos personales.

Depende de: server/SPEC 01 (define qué se filtra). Espera: el DSN del escritorio.
Entra: errores del proceso principal y del renderer; `beforeSend` con el filtro común; apagado si no hay DSN; opción en Configuración para no enviar nada.
```

### [ ] 4. SPEC 05 — Firma del instalador

```text
/spec desktop SPEC 05 — Firma del instalador de Windows y notarización de macOS en release-desktop.yml.

Depende de: nada. Espera: certificado (Azure Trusted Signing u OV/EV) y la cuenta de Apple Developer.
Entra: firma en el job de Windows con secrets del repo; notarización y actualización automática en macOS; verificación de la firma en el CI.
```

## Etapa B — Interfaz

### [ ] 5. SPEC 06 — Paleta de comandos y buscar en la página

```text
/spec desktop SPEC 06 — Paleta de comandos (acciones, no solo chats) y buscar en la página con Ctrl+F.

Depende de: nada.
Entra: paleta con acciones de la app y de Work (hoy Ctrl+K solo busca conversaciones: `features/shell/components/search-dialog.tsx`); búsqueda en la página con `webContents.findInPage` y su barra.
Pregunta a resolver: tecla de la paleta (Ctrl+K pasa a paleta con chats dentro, o Ctrl+Shift+P aparte); si la paleta va también a la web.
```

### [ ] 6. SPEC 07 — Contexto, temas y paneles divididos

```text
/spec desktop SPEC 07 — Desglose del contexto en Work, temas y paneles divididos.

Depende de: nada.
Entra: qué ocupa cuántos tokens en la conversación (sistema, herramientas, archivos, historial); temas según `DESIGN.md`; dividir el espacio en dos conversaciones o conversación + archivo.
```

### [ ] 7. SPEC 08 — Inglés

```text
/spec desktop SPEC 08 — Interfaz del escritorio en inglés, sobre la base de la web.

Depende de: web/SPEC 03.
Entra: copiar la base de la web; textos propios de Electron (bandeja, menús nativos, diálogos, HUD de voz); voz y wake word siguen reconociendo «Mayo» y «May-O».
```

### [ ] 8. SPEC 09 — Perfiles

```text
/spec desktop SPEC 09 — Perfiles en el escritorio: varias configuraciones (modelo, voz, permisos, carpeta de Work) y cambio rápido.

Depende de: nada.
Entra: crear, cambiar y borrar perfiles; cada uno con sus datos aparte; el perfil activo visible en la barra.
Pregunta a resolver: si un perfil puede usar otra cuenta de May-O.
```

## Etapa C — Distribución

### [ ] 9. SPEC 10 — Más plataformas

```text
/spec desktop SPEC 10 — Builds para macOS Intel, Linux arm64, .rpm y .msix, y Piper en macOS y Linux ARM.

Depende de: SPEC 05 (la firma aplica a los nuevos).
Entra: objetivos nuevos en electron-builder y en el CI; binarios de Piper por plataforma; prueba de arranque en el CI donde haya runner.
Fuera: Microsoft Store (necesita la cuenta de Partner Center).
```

## Fuera de esta cola (decisión aparte)

- **Recorte hacia Work + voz.** Por ahora se deja tal cual. Si se decide
  (esconder tras «Modo avanzado», borrar o solo reordenar), es un spec más.
  Lo que no es Work ni voz:

  | Qué                                               | Dónde                                                          |
  | ------------------------------------------------- | -------------------------------------------------------------- |
  | Batalla de modelos                                | `features/battle-ai`, `app/(chat)/battle`                      |
  | Extensiones, conectores y skills de la cuenta     | `features/plugins`, `features/skills`, `app/(chat)/extensions` |
  | Proyectos del Chat (se solapan con los de Work)   | `features/projects`                                            |
  | Instancia remota («Tu servidor»)                  | `features/remote`, `electron/remote-instance.ts`               |
  | Límites de gasto, modelos del navegador, importar | `features/user`                                                |
  | Pulso (métricas de voz)                           | `app/(chat)/pulse`                                             |

  No se tocan (Work y voz dependen de ellos): `ConversationSpace`,
  proveedores locales y claves, MCP locales, navegador y `pc_*`, doctor y
  actualizaciones.

- **Reentrenar «Hey Mayo» con voz real:** necesita grabaciones de la persona
  dueña; con ellas, el reentrenamiento es un spec más.
