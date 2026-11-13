# Specs

Un spec = una función grande definida antes de programarse. Cada uno vive en la
carpeta de **su** proyecto: `specs/<proyecto>/NN-slug.md`. Formato y flujo:
sección «Specs» del `AGENTS.md` de la raíz. Skills: `/spec <proyecto> …` y
`/spec-impl <proyecto> NN-slug`.

| Proyecto  | Carpeta del código | Specs                                                    |
| --------- | ------------------ | -------------------------------------------------------- |
| `mayo`    | `apps/mayo`        | 6 implementados, 1 borrador, 54 planeados: [`mayo/README.md`](mayo/README.md)               |
| `web`     | `apps/web`         | —                                                        |
| `desktop` | `apps/desktop`     | — (planeado: adaptador del motor de Rust, `mayo/SPEC 94`) |
| `mobile`  | `apps/mobile`      | —                                                        |
| `server`  | `apps/server`      | —                                                        |
| `cli`     | `apps/cli`         | — (solo arreglos; lo nuevo va a `mayo`)                  |
| `agent`   | `packages/agent`   | — (solo arreglos; lo nuevo va a `mayo`)                  |
| `config`  | `packages/config`  | —                                                        |

## Índice por proyecto

Un proyecto con muchos specs lleva su propio `specs/<proyecto>/README.md`:
bloques de numeración, dependencias, estado de cada spec y lo **planeado**
(specs que todavía no tienen archivo). Hoy solo `mayo` lo tiene. Si existe,
manda sobre la numeración: un spec nuevo toma el número que le da ese mapa, o
el siguiente libre de su bloque.

Mantén esta tabla y el mapa del proyecto al día cuando un spec cambie de
estado.
