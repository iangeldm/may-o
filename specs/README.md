# Specs

Un spec es una función grande definida antes de programarse: qué entra, qué
no, los pasos y los criterios de aceptación que se verifican al terminar.
Cada uno vive en la carpeta de **su** proyecto: `specs/<proyecto>/NN-slug.md`.
El formato está en la sección «Specs» del `AGENTS.md` de la raíz.

Lo que falta escribir está en la `COLA.md` de cada proyecto, en orden; la
de `mayo` es [`mayo/COLA.md`](mayo/COLA.md).

| Proyecto  | Carpeta del código | Specs                               |
| --------- | ------------------ | ----------------------------------- |
| `mayo`    | `apps/mayo`        | 7 implementados, 1 borrador (abajo) |
| `web`     | `apps/web`         | [cola](web/COLA.md)                 |
| `desktop` | `apps/desktop`     | [cola](desktop/COLA.md)             |
| `mobile`  | `apps/mobile`      | [cola](mobile/COLA.md)              |
| `server`  | `apps/server`      | [cola](server/COLA.md)              |
| `cli`     | `apps/cli`         | — (solo arreglos)                   |
| `agent`   | `packages/agent`   | — (solo arreglos)                   |
| `config`  | `packages/config`  | —                                   |

## `mayo`

| SPEC                                         | Qué                                                                                            | Estado       |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------ |
| [01](mayo/01-cerrar-fase-4.md)               | Proveedor real, agente real, CI en tres sistemas, llavero en Linux                             | Implementado |
| [02](mayo/02-respuestas-truncadas.md)        | Respuestas cortadas por el tope de salida: continuar, reanudar, código 2 en `-p`               | Implementado |
| [03](mayo/03-cerrar-fase-4-de-verdad.md)     | Agente real 3 de 3 con un modelo fijo, llavero de Linux en el CI, `sh_kill` estable en Windows | Implementado |
| [10](mayo/10-estado-de-seguridad.md)         | Contenido externo marcado y delimitado; `tainted`/`exposed`; `/confiar`, `/exposicion`         | Implementado |
| [11](mayo/11-secretos-y-entorno-de-hijos.md) | Detector de secretos, `Redactor`, entorno de los procesos hijos por lista permitida            | Implementado |
| [12](mayo/12-reglas-de-red.md)               | Reglas de red N0–N6, presupuestos, PSL, decisión estructurada                                  | Implementado |
| [13](mayo/13-modo-sin-persona.md)            | `mayo -p`: negaciones a stderr, código 4, evento `exit`                                        | Implementado |
| [70](mayo/70-benchmarks-y-linea-base.md)     | Benchmarks Rust vs TS, panel en `RENDIMIENTO.md`, job del CI contra `main`                     | Borrador     |

El diseño que implementan está en
[`apps/mayo/docs/SEGURIDAD.md`](../apps/mayo/docs/SEGURIDAD.md) y
[`apps/mayo/docs/TRUNCADO.md`](../apps/mayo/docs/TRUNCADO.md); lo verificado,
en [`apps/mayo/docs/VALIDACION.md`](../apps/mayo/docs/VALIDACION.md).
