# Respuestas truncadas por el tope de tokens de salida

Estado al 2026-11-11. **Solo especificación:** el comportamiento actual no se
ha cambiado. §1 describe lo que hace hoy el código (leído en
`crates/mayo-agent/src/engine.rs`, `crates/mayo/src/headless.rs`,
`crates/mayo-tui/src/app.rs`, `crates/mayo-protocol/src/event.rs`); §2 lo que
se propone; §3 cómo se acepta.

El tope es `max_output_tokens` (`config.toml`, también del proyecto) o el
del adaptador (Anthropic: 8192). Los tres adaptadores traducen su motivo a
`StopReason::MaxTokens` (`max_tokens`, `MAX_TOKENS`, `length`).

## 1. Hoy

| Caso | Qué pasa | Evidencia |
| --- | --- | --- |
| Texto cortado, sin llamadas | Se guarda y se muestra lo que llegó. El turno termina con `FinishReason::Truncated`. No hay continuación automática | `engine.rs` (`truncated && calls.is_empty()`) |
| Llamada cortada a mitad de su entrada | La entrada incompleta (no es objeto) se guarda como `{}` (si no, el proveedor rechazaría el historial), **no se ejecuta** y el modelo recibe por qué y cómo partirla. El turno sigue | `keep`, `broken_call_notice`; escenario `se_recupera_de_errores_…`; `live.rs::survives_a_truncated_tool_call` |
| Llamadas completas antes de la cortada, en la misma respuesta | Se ejecutan normalmente (cada una pasa por su permiso) | `calls_of` + `run_tools` |
| Todo el tope gastado en razonamiento | Cuenta como salida: termina `Truncated` sin texto | `Collector::has_output` |
| Reintentos | Ninguno específico. Lo que frena una llamada cortada que se repite es lo general: `LoopGuard`, 12 fallos seguidos, `max_steps`, `max_tool_calls` | `tools.rs` |
| Sesión | El mensaje parcial queda en `messages`. `/resume` contesta «No hay ningún turno a medias» (el último mensaje es del asistente) y `FinishReason::is_resumable` excluye `Truncated`. Hay que escribir «sigue» a mano | `resumable`, `event.rs` |
| TUI | Aviso «La respuesta se cortó por el tope de tokens de salida.» | `app.rs` |
| `mayo -p` | Mismo aviso por stderr y **código de salida 0**, igual que un turno completo. Con `--json`, `turn_finished.reason = "truncated"` | `headless.rs` |

Problemas:

1. Un script que usa `mayo -p` sin `--json` no distingue una respuesta
   cortada de una completa (exit 0).
2. Tras un texto cortado no hay forma de continuar salvo un mensaje nuevo, y
   tras reabrir la conversación no queda rastro de que se cortó.
3. Una llamada que se corta una y otra vez (el modelo insiste en escribir el
   archivo entero) gasta pasos hasta un tope general.

## 2. Propuesta

### Texto

- **Continuación automática**, solo si la respuesta cortada no trae
  llamadas: el motor añade una nota (`Part::Notice`, como la de reanudar):
  «[Continuación] Tu respuesta se cortó por el tope de salida. Sigue
  exactamente donde quedó, sin repetir lo ya escrito.» y vuelve a llamar.
  Es un paso más (cuenta para `max_steps`).
- **Tope:** `max_continuations` en el `config.toml` de la persona, por
  defecto 2; 0 lo apaga. Un proyecto no puede subirlo (cuesta dinero).
- Las continuaciones son mensajes nuevos del asistente: nada se reescribe
  en la base (regla 11). La TUI las pinta seguidas, sin el aviso intermedio.
- Agotado el tope, el turno termina `Truncated`.
- **Solo razonamiento, sin texto ni llamadas:** una continuación con una
  nota distinta («responde ya, sin razonar más»); si vuelve a pasar,
  `Truncated`.

### Llamadas a herramientas

- Se conserva lo de hoy: la cortada no corre, vuelve al modelo con el motivo
  y las completas anteriores corren.
- **Nuevo tope:** 2 respuestas **seguidas** con una llamada cortada →
  el turno termina `Truncated` con un error que diga qué subir
  (`max_output_tokens`) o cómo partir el trabajo. No se continúa
  automáticamente una llamada a medias (no hay forma fiable de pegar JSON
  partido entre proveedores).

### Estado y reanudación

- `Truncated` pasa a ser reanudable: `is_resumable` lo incluye y `/resume`
  usa la misma nota que la continuación automática.
- Para que se sepa tras reabrir, se guarda el motivo de fin de cada mensaje
  del asistente (`messages.stop_reason`, nula en los viejos). `resumable`
  acepta un último mensaje del asistente con `stop_reason = max_tokens`.
- **Migración:** el esquema hoy es la versión 2 (comprobado el 2026-11-11 en
  `MIGRATIONS`). El número se asigna al implementar (regla en `FASE5.md`
  §1.5): con el orden de `ROADMAP.md` (5.0 primero), esta es la **versión
  4** y la 3 es el estado de seguridad de 5.0. Si esto se implementa antes
  que 5.0, toma la 3 y se corrigen los dos documentos en el mismo cambio.

  ```sql
  ALTER TABLE messages ADD COLUMN stop_reason TEXT; -- end_turn | tool_use | max_tokens | …; NULL en los viejos
  ```

### `mayo -p`

- `Truncated` sale con **código 2**, el de «se alcanzó un tope»
  (`StepLimit`/`ToolLimit`/`TimeLimit`), y el aviso de stderr añade
  `Sigue con mayo -c -p "sigue"`. Es un cambio incompatible para quien
  dependía del 0: va en `### Changed` del CHANGELOG.
- `--json` no cambia (ya da `reason`).

## 3. Criterios de aceptación y pruebas

Todas con `ScriptedProvider` (unidad) o el modelo reactivo de
`tests/common` (comportamiento); ninguna necesita clave.

| # | Criterio | Prueba |
| --- | --- | --- |
| T1 | Texto cortado una vez → una continuación → `Completed`; en la base, dos mensajes del asistente y una nota | unidad, `engine.rs` |
| T2 | Texto cortado 3 veces con `max_continuations = 2` → `Truncated` tras 3 llamadas al modelo | unidad |
| T3 | `max_continuations = 0` → comportamiento de hoy | unidad |
| T4 | Respuesta con texto cortado **y** una llamada completa → la llamada corre, no hay continuación | unidad |
| T5 | Llamada cortada 2 veces seguidas → `Truncated` y error con `max_output_tokens`; cortada y luego bien → `Completed` | unidad + `behavior.rs` |
| T6 | Solo razonamiento cortado → nota «responde ya», luego `Completed` | unidad |
| T7 | `Truncated` → `/resume` continúa; tras cerrar y reabrir (`mayo -c`), también | unidad + `behavior.rs` |
| T8 | La migración de `stop_reason` (4 si 5.0 llegó antes, si no 3) abre una base del esquema anterior sin perder mensajes ni el estado de seguridad | `mayo-store` |
| T9 | `mayo -p` con respuesta cortada sin continuaciones → exit 2 y aviso en stderr; `--json` con `reason = "truncated"` | `behavior.rs` |
| T10 | Un proyecto que fija `max_continuations` no cambia nada (no está en `PROJECT_KEYS`) | `mayo-core` |
| T11 | Con modelo real: `live.rs` sigue verde (la llamada cortada no rompe el historial) | manual, `ROADMAP.md` §5 |

Hecho cuando T1–T10 pasan en Windows y Linux y T11 se corrió con al menos
un proveedor.
