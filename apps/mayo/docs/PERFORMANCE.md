# Rendimiento de `mayo`: Rust frente a TypeScript

Cifras reproducibles de lo que siente la persona, medidas igual en el `mayo`
de Rust (`apps/mayo`) y en el de TypeScript (`apps/cli`), más los internos
de Rust. Las mide `crates/mayo-bench` (SPEC 70). Este documento es a mano
salvo el bloque del panel, que se regenera con:

```bash
pnpm --filter may-o-mayo bench:panel
```

(Compila `mayo` y `mayo-bench` en release, construye `apps/cli/dist`, mide
los dos lados 10 veces por métrica y reescribe solo lo que hay entre las
marcas del panel.)

## Panel

<!-- panel:start -->

_Generado con `pnpm --filter may-o-mayo bench:panel`. No lo edites a mano._

| | |
| --- | --- |
| Fecha | 2026-11-13 |
| Procesador | AMD Ryzen 7 7435HS |
| Memoria | 23.7 GiB |
| Sistema | Microsoft Windows 11 Home Single Language 10.0.26300 (x86_64) |
| Commit | `d30ee163 (con cambios sin commit)` |
| `mayo` (Rust) | 0.1.0 |
| `@may-o/cli` (TS) | 0.2.2 |
| Node | v26.13.0 |
| Corridas por métrica | 10 |

| Métrica | Rust (mediana) | Rust (p95) | TS (mediana) | TS (p95) | TS / Rust |
| --- | ---: | ---: | ---: | ---: | ---: |
| Arranque hasta la TUI lista (`tui_startup`) | 87.0 ms | 96.8 ms | 2202.0 ms | 2400.3 ms | 25.3× |
| Tecla → cuadro (`key_to_frame`) | 15.2 ms | 15.9 ms | 38.5 ms | 76.3 ms | 2.5× |
| `-p "hola"` hasta el exit (`p_hello`) | 49.3 ms | 54.5 ms | 1830.7 ms | 2453.5 ms | 37.1× |
| Memoria en reposo (`rss_idle`) | 12.8 MiB | 12.9 MiB | 144.3 MiB | 149.2 MiB | 11.3× |
| Memoria tras 200 mensajes (`rss_200`) | 15.9 MiB | 16.1 MiB | 320.1 MiB | 339.4 MiB | 20.1× |
| Tamaño instalado (`installed_size`) | 9.8 MiB | 9.8 MiB | 57.8 MiB | 57.8 MiB | 5.9× |
| `fs_grep` en el repo sintético (`fs_grep_repo`) | 5140.5 ms | 6569.9 ms | — | — | — |
| `fs_find` en el repo sintético (`fs_find_repo`) | 434.3 ms | 484.5 ms | — | — | — |

Sin cifra («—»):

- `fs_grep_repo` (TS): falló fs_grep_repo: corrida de calentamiento: la herramienta no contó las 73 agujas visibles del repo (fuera del .gitignore): "Encontré 12 agujas en total."
- `fs_find_repo` (TS): falló fs_find_repo: corrida de calentamiento: la herramienta no contó las 88 agujas visibles del repo (fuera del .gitignore): "Encontré 100 agujas en total."

<!-- panel:end -->

## Cómo se mide

- **Modelo simulado.** Un servidor HTTP propio en `127.0.0.1` que habla Chat
  Completions por SSE con respuestas fijas (`src/fake_model.rs`). No hay red
  de fuera ni modelo de verdad: se mide a `mayo`, no al proveedor. Los dos
  lados lo usan como proveedor local `custom` (Rust: `config.toml`; TS:
  `config.json` con `local.custom.baseUrl`, que el CLI sí permite cambiar).
- **Aislamiento.** Cada medición corre con `MAYO_HOME`, `HOME`,
  `USERPROFILE`, `APPDATA`, `LOCALAPPDATA` y `XDG_*` apuntando a una carpeta
  temporal, sin llavero (`MAYO_NO_KEYRING`) y sin `MAYO_MODEL`, `MAYO_MODE` ni
  `MAYO_PROFILE` heredados. Nunca se tocan `<data>/mayo` ni el `<home>` reales.
- **Pantalla.** Las métricas de la TUI abren el programa en una
  pseudoterminal de 120×40 (ConPTY en Windows, openpty en Unix) y leen lo que
  dibuja con un emulador de terminal (`vt100`). No hay marcas de tiempo dentro
  de ninguno de los dos: solo se mira la pantalla, como la persona.
- **Corridas.** 10 por métrica, más una de calentamiento que no cuenta donde
  hay arranque. Se dan la mediana y el p95 (rango más cercano: siempre un
  valor medido). Una corrida que falla nunca se mezcla con las buenas.

| Métrica | Qué es |
| --- | --- |
| `tui_startup` | Desde lanzar el proceso hasta que se ve el compositor vacío. |
| `key_to_frame` | Desde escribir una tecla en la PTY hasta que su carácter se ve en el compositor. |
| `p_hello` | `mayo -p "hola"` hasta el exit; se comprueba que la respuesta llegó a stdout. |
| `rss_idle` | Memoria residente con la TUI lista y 750 ms sin dibujar. |
| `rss_200` | Memoria residente tras 100 mensajes enviados por la PTY y sus 100 respuestas. |
| `installed_size` | Rust: el binario de release. TS: `apps/cli/dist` más el cierre de sus dependencias de producción (`dependencies` y las `optionalDependencies` instaladas). **Node no se cuenta.** |
| `fs_grep_repo`, `fs_find_repo` | Un `-p` cuyo modelo pide `fs_grep`/`fs_find` sobre el repo sintético, menos un `-p "hola"` medido justo antes en la misma carpeta. Solo vale si la herramienta encontró todas las agujas visibles. |

**Repo sintético.** `mayo-bench repo <carpeta>` lo genera con la semilla 70:
30 000 archivos, `.gitignore` con `vendor/`, `node_modules/` y `*.log`,
binarios y carpetas de hasta 17 niveles. Es idéntico byte a byte en cualquier
máquina (lo comprueba el hash del árbol). Hay 73 líneas con la aguja y 88
archivos `*_needle.rs` fuera de lo ignorado; lo ignorado también lleva agujas,
así que una herramienta que no respete el `.gitignore` no cuadra.

**Internos (solo Rust).** `cargo bench -p mayo-bench` (criterion): estimación
de tokens y poda sobre una sesión de 5 000 mensajes, abrir y leer esa sesión
del store, y `fs_grep`/`fs_find` llamados directamente. En Linux,
`mayo-bench instructions` cuenta sus instrucciones con valgrind (callgrind),
descontando la preparación.

## Lo que hay que saber al leer el panel

- **Windows: `key_to_frame` ronda los 15 ms en los dos lados.** Parece la
  cadencia con la que ConPTY vuelca la pantalla, no `mayo`; sin comprobar.
  En Linux (openpty) se espera otra cifra.
- **TS no tiene cifra de `fs_grep_repo` ni de `fs_find_repo`.** Su `fs_grep`
  recorre como mucho 5 000 archivos y 8 s, así que solo ve una parte de las
  agujas; su `fs_find` no respeta el `.gitignore` y se para en 100
  resultados. Medir su tiempo compararía trabajos distintos.
- **`fs_grep` de Rust tarda varios segundos en el repo sintético** (también
  llamado directamente, sin proceso). Es una cifra mala anotada aquí: su
  arreglo va en otro spec (SPEC 70 solo mide).
- **El arranque de TS en una carpeta grande** (`-p "hola"` dentro del repo
  sintético) tarda más que en una vacía; por eso los `-p` de las métricas
  `fs_*` tienen un tope de 180 s en vez de 60 s.

## Lo no verificado

- macOS no se ha medido. Linux se mide en el CI (job `mayo-bench`, solo
  Rust: `main` contra la rama).
- El conteo de instrucciones solo corre en Linux.
