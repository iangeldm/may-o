# Diagnóstico

## Cómo leer los números

| Dato                    | Bien                            | Atención | Problema                                         |
| ----------------------- | ------------------------------- | -------- | ------------------------------------------------ |
| Disco del sistema libre | > 20 %                          | 10–20 %  | < 10 % (el sistema se pone lento y no actualiza) |
| Memoria en uso          | < 75 %                          | 75–90 %  | > 90 % sostenido                                 |
| Procesador              | < 30 % en reposo                | 30–70 %  | > 70 % sin nada abierto                          |
| Batería (salud)         | > 80 % de la capacidad original | 60–80 %  | < 60 %: considerar cambio                        |

## Síntoma → qué mirar primero

- **Lento al abrir todo**: disco libre y memoria.
- **Lento después de un rato**: procesos con memoria creciente (pestañas del navegador, apps que se quedan abiertas).
- **Ventilador / calor**: procesador; un proceso al 100 % sin motivo.
- **Sin espacio**: Descargas, Papelera, videos, carpetas de caché.

## Procesos que NO se cierran

- Windows: `System`, `Registry`, `smss`, `csrss`, `wininit`, `winlogon`, `services`, `lsass`, `svchost`, `dwm`, `explorer` (cierra el escritorio), `MsMpEng` (antivirus), `Memory Compression`.
- macOS: `kernel_task`, `WindowServer`, `launchd`, `loginwindow`, `mds`/`mdworker` (indexado, baja solo), `coreaudiod`.
- Linux: `systemd`, `Xorg`/`gnome-shell`/`kwin`, `pulseaudio`/`pipewire`, `NetworkManager`.
- May-O y su motor de voz (`May-O`, `whisper-server`).

Si uno de estos consume mucho, explica qué es y que suele bajar solo (indexado, actualizaciones).

## Procesos que suelen poder cerrarse (con permiso)

Navegadores con muchas pestañas, apps de chat abiertas en segundo plano, lanzadores de juegos (Steam, Epic), Teams/Zoom sin reunión, apps de nube sincronizando (pausar mejor que cerrar). Antes de cerrar, pregunta si hay trabajo sin guardar.
