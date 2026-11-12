# SPEC 11 — Secretos y entorno de los procesos hijos (5.0, parte 2)

> **Estado:** Implementado
> **Proyecto:** mayo (apps/mayo)
> **Depende de:** SPEC 10
> **Fecha:** 2026-11-11
> **Objetivo:** Que un proceso hijo no herede las claves de `mayo` y que ningún secreto conocido llegue al modelo en la salida de una herramienta.

Diseño: `apps/mayo/docs/FASE5.md` §1.7 (seguridad de los datos, `pass_env`),
§1.4 («Qué enciende `exposed`»), §9 (`shell/process.rs`).

## Alcance

**Entra:**

- `secrets.rs`: detector de secretos en texto (PEM, formatos de tokens, `NOMBRE=valor`), sus huellas y el `Redactor` en streaming.
- `SecretSet`: los valores que `mayo` conoce (llavero, variables de claves, sesión de la cuenta), construido por el binario.
- Procesos hijos: `env_clear()` + base por plataforma + `[shell] pass_env`; un `Redactor` por tubería **antes** de `Capture`.
- Ocultar valores del `SecretSet` en todo resultado de herramienta, en las formas de §1.7 (literal, `%xx`, base64, base64url, hex, UTF-16LE).
- `exposed` por contenido: un resultado local donde el detector encuentra un secreto, y comandos que vuelcan variables (`env`, `printenv`, `set`, `Get-ChildItem env:`…) o leen el llavero.
- `config.toml` de la persona fuera del alcance del modelo, también con `MAYO_HOME` en otra carpeta (hardline con la ruta real de `<home>`).
- `doctor` muestra `pass_env` efectivo.

**Fuera de alcance (para otros specs):**

- N3b (huellas de secretos en una petición de red): usa lo de aquí, se decide en el SPEC 12.
- base64 de UTF-16LE de `powershell -EncodedCommand` (D9): limitación declarada.
- Proxy con autenticación (D8).

## Modelo de datos

- `crates/mayo-permissions/src/secrets.rs` (nuevo): el detector, las huellas y el `Redactor` con los nombres y topes de §1.7 (retiene como mucho `L − 1` bytes de cola).
- `crates/mayo-tools/src/context.rs`: `ToolContext` lleva el `SecretSet` (solo lectura) y la lista de entorno permitida.
- `crates/mayo-core/src/config.rs`: `[shell] pass_env: Vec<String>` solo desde la configuración de la persona, validado al cargar (`*` no vale).
- `crates/mayo-permissions/src/command.rs` y `hardline.rs`: reconocer volcados de entorno y lecturas del llavero; ruta real de `<home>`.

## Plan de implementación

1. `secrets.rs`: detector y huellas con su tabla de casos. Comprobar: `cargo test -p mayo-permissions`.
2. `Redactor` en streaming con cortes en cualquier byte y las formas de §1.7. Comprobar: tabla + prueba de propiedades con valores partidos; memoria del peor caso medida.
3. `pass_env` en `mayo-core` y `SecretSet` construido en `crates/mayo/src/context.rs`. Comprobar: un proyecto no puede fijar `pass_env`.
4. `crates/mayo-tools/src/shell/process.rs`: entorno por lista permitida y `Redactor` por tubería (`sh_run`, `sh_start`/`sh_output`). Comprobar: A24 y A30 en PowerShell, cmd y bash.
5. Redacción en el resto de resultados (`fs_*`, spill) y `exposed` por contenido y por comando de volcado. Comprobar: A25 completo.
6. Hardline de `<home>/config.toml` con `MAYO_HOME` estándar y cambiado. Comprobar: A39.
7. `doctor`, `CHANGELOG.md` (`### Changed`: los hijos ya no heredan el entorno; cómo usar `pass_env`), `apps/mayo/AGENTS.md`, medida del `Redactor` en `VALIDACION.md`.

## Criterios de aceptación

- [x] Un hijo de `sh_run` no ve `ANTHROPIC_API_KEY`, `GITHUB_TOKEN` ni otra variable fuera de la base y `pass_env`; `PATH` sí, y `cargo --version` y `git --version` funcionan (A24).
- [x] Un valor del `SecretSet` impreso por un hijo llega oculto al modelo en todas las formas de §1.7, también partido entre dos lecturas y entre stdout y stderr (A30).
- [x] `fs_grep "KEY" .` no lee `.env`; `fs_grep "KEY" .env` pregunta y enciende `exposed` (A25).
- [x] El modelo no puede cambiar `pass_env` por ningún camino (A39).
- [x] La memoria del `Redactor` con los topes de §1.7 está anotada en `VALIDACION.md`.
- [x] Las 12 herramientas y los 10 escenarios de la fase 4 siguen verdes; `cargo test --workspace` en Windows y Linux. La base de entorno de macOS queda «sin verificar» si no hay CI de macOS.

## Decisiones

- **Sí:** lista permitida, no lista negada: una variable nueva con una clave no se cuela.
- **Sí:** el `Redactor` va antes de `Capture`: lo que no entra al búfer no llega al spill ni al registro.
- **No:** `pass_env = ["*"]`; se rechaza al cargar.

## Riesgos

- **Rompe a quien dependía de heredar variables** (`FASE5.md` §9, riesgo medio): CHANGELOG, mensaje claro y `doctor`.
- La salida en vivo se retrasa hasta `L − 1` bytes.
- Formas no cubiertas (D9, cifrado, trocear a mano): se declaran como límite en `VALIDACION.md`, no como cubiertas (§1.10).

## Qué no entra en este spec

- Reglas de red y peticiones; ningún cambio en `gate.rs` más allá de reconocer comandos.
