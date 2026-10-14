# Limpieza segura por sistema

Solo lo de esta lista. Todo lo demás se propone, no se toca. Mide antes (tamaño con fs_info o fs_list) para decir cuánto libera.

## Siempre seguro (con el sí de la persona)

- **Papelera**: pc_empty_recycle_bin. No se puede deshacer: dilo.
- **Descargas**: instaladores ya usados (.exe, .msi, .dmg, .pkg) y .zip ya descomprimidos (si existe la carpeta con el mismo nombre al lado). Proponer, nunca en bloque sin mostrar la lista.
- **Duplicados evidentes**: «archivo (1).pdf» con el mismo tamaño que «archivo.pdf».

## Windows

| Qué                    | Dónde                                                          | Nota                                                                         |
| ---------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Temporales del usuario | `%TEMP%` (`C:\Users\<persona>\AppData\Local\Temp`)             | Seguro; algunos archivos estarán en uso y no se moverán: es normal           |
| Liberador del sistema  | `ms-settings:storagesense` (pc_open_settings)                  | Mejor que borrar a mano: abre «Sensor de almacenamiento» y guía a la persona |
| Caché de navegadores   | Desde el navegador (Configuración → Privacidad → Borrar datos) | Guía; no borres carpetas de perfiles                                         |

No tocar: `C:\Windows`, `WinSxS`, `Program Files`, `ProgramData`, `pagefile.sys`, `hiberfil.sys`, `AppData\Roaming` (configuraciones de apps).

## macOS

| Qué                  | Dónde                                                      | Nota                                      |
| -------------------- | ---------------------------------------------------------- | ----------------------------------------- |
| Almacenamiento       | Ajustes → General → Almacenamiento (pc_open_settings)      | Tiene recomendaciones seguras del sistema |
| Cachés del usuario   | `~/Library/Caches/<app>` de apps concretas que pesen mucho | Solo de una app cerrada y explicándolo    |
| Descargas y Papelera | `~/Downloads`, Papelera                                    | Igual que arriba                          |

No tocar: `/System`, `/Library`, `~/Library/Application Support`, `~/Library/Containers`, bibliotecas de Fotos o Música (se gestionan desde la app).

## Linux

| Qué                 | Comando o lugar                         | Nota                                                        |
| ------------------- | --------------------------------------- | ----------------------------------------------------------- |
| Caché de miniaturas | `~/.cache/thumbnails`                   | Seguro                                                      |
| Caché de paquetes   | `sudo apt clean` / `sudo dnf clean all` | Pide contraseña: explícalo; lo ejecuta la persona si quiere |
| Registros viejos    | `journalctl --vacuum-time=2weeks`       | Requiere sudo; solo si la persona lo pide                   |

No tocar: `/usr`, `/etc`, `/var/lib`, `/boot`, paquetes del sistema.

## Archivos grandes personales

Busca los más grandes en Descargas, Videos y Escritorio (fs_find + fs_info). Muestra los 10 más pesados con tamaño y fecha. La persona decide; lo aprobado va a la Papelera con fs_delete.
