# `mayo` en Windows, Linux y macOS

Qué hace distinto `mayo` en cada sistema, qué está comprobado y qué límites
tiene. «Comprobado» significa que los tests corrieron ahí de verdad; lo demás
lo dice.

## Estado

| | Windows 11 | Linux (Ubuntu 26.04) | macOS |
| --- | --- | --- | --- |
| Compila (`cargo build --release`) | comprobado | comprobado | sin comprobar (CI) |
| `cargo test --workspace` | comprobado (271) | comprobado (272) | sin comprobar (CI) |
| Consola de `sh_run` | PowerShell (`pwsh` si está) o `cmd` | `bash` | `bash` |
| Matar el árbol de procesos | `taskkill /T /F` | TERM al grupo, luego KILL | igual que Linux |
| Llavero | Credential Manager | Secret Service (D-Bus) | Keychain |
| Carpeta de datos | `%APPDATA%\mayo\v2` | `$XDG_DATA_HOME/mayo/v2` | `~/Library/Application Support/mayo/v2` |

El CI (`.github/workflows/ci.yml`, job `mayo-rust`) corre formato, clippy,
tests, el binario de release y un arranque (`--version`, `sessions`) en
`ubuntu-latest`, `windows-latest` y `macos-latest`.

## Archivos

Vale en los tres sistemas:

- **Leer antes de cambiar.** `fs_edit`, `fs_write` (sobre un archivo que
  existe) y `fs_delete` exigen que el agente haya leído el archivo en la
  sesión y que no haya cambiado desde entonces (tamaño y huella del
  contenido). Lo que otro programa cambie entre la lectura y la escritura no
  se pisa: la herramienta falla y pide releer.
- **Escritura atómica.** El contenido va a un temporal en la misma carpeta,
  se baja a disco (`fsync`) y se renombra encima. Si falla a medias, el
  original queda intacto y el temporal se borra. Lo escrito se relee para
  confirmar que quedó como se pidió.
- **Enlaces.** Las rutas se clasifican por su ruta **real**: un enlace dentro
  de la carpeta de trabajo que apunta afuera cuenta como afuera. Escribir a
  través de un enlace cambia su destino y conserva el enlace. `fs_delete`
  borra el enlace, nunca lo que apunta, y no borra carpetas con contenido
  (no hay borrado recursivo: no puede salirse por un enlace).
- **Entre el permiso y la ejecución.** Justo antes de correr, el motor vuelve
  a calcular qué toca la acción; si ya no es lo que se aprobó (alguien movió
  un enlace o creó un archivo), no corre.

Límites conocidos:

| Límite | Sistemas | Detalle |
| --- | --- | --- |
| Enlaces duros | todos | Renombrar encima crea un archivo nuevo: los demás nombres del enlace duro se quedan con el contenido viejo. No se detectan |
| Permisos propios del archivo (ACL) | Windows | El archivo reescrito hereda los permisos de su carpeta; una ACL puesta a mano en el archivo se pierde. El atributo de solo lectura sí se respeta (no se escribe) |
| Dueño y atributos extendidos | Linux, macOS | Se conservan los bits de permiso (`chmod`), no el dueño si era otro, ni `xattr`, ni las etiquetas de Finder |
| Archivo abierto por otro programa | Windows | El renombrado se reintenta 4 veces (antivirus, indexador); si sigue bloqueado, falla y el original queda intacto |
| Ventana entre comprobar y renombrar | todos | La huella se compara justo antes de escribir; un cambio en esos microsegundos no se detecta |
| Archivos que no son UTF-8 | todos | `fs_read` los muestra con caracteres de reemplazo; `fs_edit` se niega a reescribirlos (los dañaría) |
| Mayúsculas | Linux | El rastreo de lecturas distingue `A.txt` de `a.txt` solo en Linux; en un volumen que no distingue (montado desde Windows) dos grafías del mismo archivo cuentan como archivos distintos: la segunda pide leerlo otra vez (falla hacia lo seguro) |

### Propio de Windows

Un mismo archivo se puede nombrar de formas que se saltarían la lista de
rutas sensibles. Todas se cierran al resolver la ruta:

- **Puntos y espacios finales** (`.ssh.`, `id_rsa `): Windows los ignora al
  abrir; se clasifica el nombre sin ellos.
- **Flujos alternos** (`.env::$DATA`, `notas.txt:oculto`): bloqueados siempre.
- **Dispositivos** (`NUL`, `CON`, `COM1`, `aux.txt`…): bloqueados siempre.
- **Rutas de red y de dispositivo** (`\\servidor\…`, `\\?\…`, `\\.\…`):
  bloqueadas siempre.
- **Nombres cortos** (`PROGRA~1`): se resuelven a la ruta real antes de clasificar.

## Procesos

- **Windows.** PowerShell tarda más de un segundo en arrancar: cada `sh_run`
  lo paga. No hay «terminar por las buenas» para un proceso sin ventana:
  cancelar es `taskkill /T /F` (el árbol entero, de golpe). Si un nieto se
  separa de su árbol (`Start-Process` con otra sesión) puede sobrevivir.
- **Linux y macOS.** Cada comando corre en su propio grupo de procesos.
  Cancelar manda `TERM` al grupo, espera 1,5 s y, si sigue vivo, `KILL`. Un
  proceso que cambie de grupo o de sesión (`setsid`, un demonio) se escapa.
- **Todos.** `stdin` es nulo (un comando que pregunta falla en vez de
  colgarse), sin paginador ni preguntas de git. Los procesos de `sh_start`
  mueren al cerrar la sesión; hay un tope de 16 a la vez. De la salida de un
  proceso se guarda como mucho 1 MiB (lo más reciente).

## Lo que no se pudo comprobar aquí

- **macOS**: no hay equipo, y el job del CI todavía no ha corrido nunca
  (`apps/mayo` aún no está en `origin`). Queda para el CI (`macos-latest`): compilación,
  llavero, `bash`, señales al grupo de procesos, rutas sin distinción de
  mayúsculas.
- **Linux con llavero real**: los tests corren con `MAYO_NO_KEYRING=1` (no hay
  Secret Service en un contenedor ni en WSL sin sesión gráfica).

## Verificación

Windows 11 y Ubuntu 26.04 (WSL2, usuario sin privilegios), Rust 1.99.1, al
2026-11-11: formato, clippy, todos los tests, binario de release y arranque.
Linux se comprobó en WSL2, que no es un Linux de escritorio: sin sesión
gráfica ni llavero. El detalle de qué cubre cada test está en
`ARQUITECTURA.md` §4.
