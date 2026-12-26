# SPEC 12 — Reglas de red N0–N6 y decisión estructurada (5.0, parte 3)

> **Estado:** Implementado
> **Proyecto:** mayo (apps/mayo)
> **Depende de:** SPEC 10, SPEC 11
> **Fecha:** 2026-11-11
> **Objetivo:** Que toda petición de red se decida por su destino y su carga antes de salir, frenando SSRF y exfiltración, sin que exista todavía ninguna herramienta de red real.

Diseño: `apps/mayo/docs/SEGURIDAD.md` §1.2 (seguridad de red), §1.6 (N0–N6,
definitivas), §1.8 («Contrato de `Decision`»), §8.1 puntos 1–3.

## Alcance

**Entra:**

- `net.rs`: parsear y normalizar URL, clasificar host/IP (público, privado, loopback, reservado, metadatos), puertos, `NetTarget`, `NetDeny`, `destino` por PSL, `carga`, forma de la petición (N4a).
- PSL vendorizada (solo sección ICANN) con `PSL.md`, `PSL_VERSION` y `scripts/update-psl.mjs`; agrupar destinos históricos si cambia.
- `Action::Network { NetTarget }` y reglas N0–N6 con su orden de evaluación; `NetContext` como entrada (estado del SPEC 10, huellas del SPEC 11).
- Presupuestos por conversación (N4b, N4c): el motor llena `thread_hosts` y `thread_egress` **antes** de dejar salir la petición; ningún contador baja.
- `gate::Decision` estructurada: `cause` (`DenyCause`, con `ApprovalRequired` y `NeedsConfig`) y `rules`, con sus invariantes; `Reserved` pasa a N0.
- «Automatizar no es autorizar»: el modo auto no cambia N0, N2–N4, N6 ni `tainted`.
- `[network] allow_private` solo en la configuración de la persona.
- Reconocer comandos de red en `command.rs` (su salida es externa).
- `PermissionRequest` con host, clase, método, carga y regla; el diálogo de la TUI gana esas dos líneas.
- `FakeNet` (herramienta de prueba con plan `Network`).

**Fuera de alcance (para otros specs):**

- DNS, sockets, HTTP, IP efectiva y redirecciones reales: `GuardedClient` (spec de `mayo-web`).
- N5–N6 ejercidas por un navegador real (spec del navegador); aquí solo la regla y su tabla.
- Cifras definitivas de los presupuestos (D6): se usan las del diseño y se fijan con `web_search`.
- Stderr y código 4 de `-p` (SPEC 13).

## Modelo de datos

- `crates/mayo-permissions/src/net.rs` (nuevo) y `psl/` (archivo vendorizado, `PSL.md`, `PSL_VERSION`).
- `crates/mayo-permissions/src/gate.rs`: `Action::Network { target: NetTarget }`; `Decision` gana `cause` (`DenyCause`) y `rules` (`GateRule`), tal como los define «Contrato de `Decision`» (§1.8), junto con `NetDenyKind`.
- `crates/mayo-agent/src/security.rs`: `NetContext` (contadores, URLs conocidas, huellas), recalculado al abrir.
- `crates/mayo-core/src/config.rs`: `[network] allow_private: Vec<String>`, validado al cargar.
- `crates/mayo-protocol/src/tool.rs`: campos nuevos de `PermissionRequest`.
- `apps/mayo/scripts/update-psl.mjs` (nuevo).

## Plan de implementación

1. `net.rs`: URL, clasificación y evasiones de destino (§1.6, tabla A5). Comprobar: tabla de casos.
2. PSL vendorizada, `destino` y casos oficiales; `update-psl.mjs` corrido una vez de punta a punta. Comprobar: SHA-256 y casos oficiales.
3. `Decision` estructurada en `gate.rs` sin cambiar ningún resultado de las tablas de hoy. Comprobar: A38; las tablas existentes intactas.
4. Reglas N0–N6, `carga`, forma y orden de evaluación, puras sobre `NetContext`. Comprobar: cada fila de la matriz de §1.6 en manual, auto y sin persona, con y sin `tainted`/`exposed` (A33).
5. Motor: `NetContext` real, registrar `thread_hosts`/`thread_egress` antes de salir, `outcome` al terminar; `FakeNet`. Comprobar: `FakeNet` solo registra peticiones decididas y con su fila (§8.1.2); A9–A16, A23, A26–A29, A35, A36, A40 en su parte de unidad y motor.
6. `allow_private`, comandos de red reconocidos, `PermissionRequest` y diálogo de la TUI. Comprobar: snapshots; `NeedsConfig` para un nombre privado sin entrada.
7. `CHANGELOG.md`, `apps/mayo/AGENTS.md` (regla: ninguna petición sin `decide`), notas de terceros de la PSL.

## Criterios de aceptación

- [x] Cada fila de la matriz de §1.6 tiene su prueba verde en los tres modos y los cuatro estados (§8.1.1).
- [x] Metadatos de nube, reservadas, esquemas no permitidos y usuario en la URL se niegan siempre; loopback e IP privada literal preguntan y sin persona se niegan (§8.2).
- [x] `FakeNet` nunca registra una petición sin su `decide` y sus filas previas (§8.1.2).
- [x] Exfiltración por consulta tras leer un secreto pregunta también en auto y con «Sí, siempre» (A9).
- [x] Ningún contador de presupuesto baja dentro de una conversación, ni con `/confiar` (§8.11).
- [x] La PSL está íntegra, documentada y pasa los casos oficiales (§8.1.3).
- [x] Las tablas de `gate.rs` de hoy dan el mismo resultado; los 10 escenarios siguen verdes; `cargo test --workspace` en Windows y Linux (Linux: lo confirma el CI del PR).

Verificación (2026-11-12, `apps/mayo/docs/VALIDACION.md`): en Windows 11, fmt, clippy `-D warnings` y `cargo test --workspace` en verde, salvo `shell::background::tests::detener_mata_el_proceso`, que ya fallaba de forma intermitente en `main` (no lo toca este spec). Linux y macOS los corre el CI del PR (`mayo-rust`).

Arreglo incluido en esta rama (es del SPEC 11, pero bloqueaba el CI del PR): el CI de Windows y macOS encontró que `el_modelo_no_puede_cambiar_pass_env` (A39) fallaba también en `main`. La hardline de `<home>` comparaba la ruta real de la carpeta con la ruta tal como la escribió el modelo, así que un alias (`/var` → `/private/var` en macOS, `RUNNER~1` en Windows, una _junction_) dejaba leer y escribir `config.toml`. Ahora `ResolvedPath` guarda `real`, toda hardline mira las dos rutas y `DataHome` reconoce la real y la escrita (`with_alias`). Reproducido en Windows con una _junction_ (falla sin el arreglo, pasa con él).

## Decisiones

- **Sí:** reglas puras en `mayo-permissions`, contadores en el motor: `mayo-permissions` sigue sin IO.
- **Sí:** la `Decision` estructurada entra aquí y no en el SPEC 13: `NeedsConfig` la necesitan las reglas de red.
- **No:** eximir una regla porque el host ya fue visitado (§1.4).
- **D4 (resuelta 2026-11-12):** `http://` público se permite pero pregunta siempre (auto incluido; nada lo recuerda). Es la regla `http` (`GateRule::PlainHttp`), que amplía el contrato de §1.8.
- **D11 (resuelta 2026-11-12):** notas en `apps/mayo/THIRD_PARTY_NOTICES.md`; `mayo doctor` muestra `PSL_VERSION` y el enlace al original. `--version` no cambia.
- **Sí:** `Action::Network { target: Result<NetTarget, NetDeny> }`, para que N0 sea una `Decision` con causa `NetDeny`.
- **Sí:** `allow_private` acepta `"host:puerto"` o `{ host, port, ips }` (un nombre necesita `ips`); lo lee `mayo-core` y lo valida el binario con `mayo-permissions` (`mayo-core` no puede depender de él).
- **Sí:** la PSL vive en `crates/mayo-permissions/data/` (como dice §1.6), no en `psl/`.
- **Sí:** arreglar aquí la hardline de `<home>` por alias (A39, SPEC 11): era un agujero de seguridad y el CI del PR no pasaba sin él; va en su propio commit `fix(mayo)`.

## Riesgos

- Es el spec más grande del bloque (matriz × modos × estados): si el paso 4 se alarga, N5–N6 se mueven al spec del navegador.
- Falsos positivos de N3/N4 que molesten en tareas reales: solo se miden con `web_search`.

## Qué no entra en este spec

- Ninguna conexión real; ningún crate nuevo.
