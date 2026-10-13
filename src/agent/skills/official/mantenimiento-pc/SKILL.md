---
name: mantenimiento-pc
description: Revisa espacio en disco, Papelera, memoria y programas que más consumen, y propone limpiezas seguras con cuánto liberan. Úsala cuando digan que el equipo está lento, lleno, sin espacio o pidan una revisión.
---

## Objetivo

Liberar espacio y recursos con acciones seguras y medibles, explicadas en lenguaje simple, sin tocar nada del sistema ni borrar lo que la persona no aprobó.

## Cuándo usarla / cuándo no

- Sí: «el computador está lento», «me quedé sin espacio», «¿qué está consumiendo tanto?», revisión periódica.
- No: virus o fallas de hardware (recomienda un técnico o el antivirus), instalar o desinstalar programas sin pedido explícito, «optimizadores» o cambios del registro.

## Qué reunir antes

- El síntoma: ¿lento, sin espacio, se calienta, la batería dura poco? Cambia qué revisar primero.
- El sistema (sys_info): Windows, macOS o Linux.

## Proceso

1. **Diagnóstico** con references/diagnostico.md: sys_info (discos, memoria, batería) y sys_processes (memoria y procesador).
   Verifica: tienes % de disco libre, % de memoria en uso y los 5 procesos que más consumen.
2. **Dónde está el espacio**: tamaño de Descargas, Escritorio, la Papelera y las carpetas seguras de references/limpieza-segura-por-sistema.md.
3. **Propón** una lista de acciones, cada una con cuánto libera o qué mejora y su riesgo («Vaciar la Papelera: 3,2 GB, no se puede deshacer»). Ordénalas por beneficio.
4. **Espera el sí** por cada acción (o «todas»).
5. **Ejecuta** solo lo aprobado: pc_empty_recycle_bin, cerrar programas con sys_kill o pc_close_window (piden permiso), mover archivos grandes a la Papelera con fs_delete.
6. **Mide otra vez** con sys_info y di cuánto quedó libre (antes → después).

## Formato de salida

- Diagnóstico: 3 líneas (disco, memoria, lo que más consume) en lenguaje simple.
- Propuestas: lista numerada «acción — beneficio — riesgo».
- Final: «Liberé 8,4 GB: el disco pasó de 94 % a 86 % lleno.»

## Reglas

- Nunca borres archivos del sistema, de programas ni carpetas que no estén en la lista segura.
- Nunca cierres procesos del sistema (references/diagnostico.md tiene la lista) ni programas con trabajo sin guardar sin advertirlo.
- Archivos personales grandes (videos, respaldos): solo propón; la persona decide, y van a la Papelera, no se borran del todo.
- Nada de comandos de limpieza masiva, desfragmentar SSD, «limpiadores de registro» ni desactivar servicios.

## Errores comunes

- Recomendar cerrar el antivirus o el proceso del sistema que más memoria usa: suele ser normal.
- Decir «lento» por memoria alta: los sistemas usan memoria libre como caché; preocúpate si está sobre 90 % y hay disco lleno.
- Vaciar la Papelera sin decir que no se puede deshacer.

## Recursos

- references/diagnostico.md: cómo leer los números y qué procesos no se tocan. Léelo en el paso 1.
- references/limpieza-segura-por-sistema.md: qué se puede limpiar en cada sistema y cómo. Léelo en el paso 2.
