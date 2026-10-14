---
name: fotos-y-documentos
description: Renombra archivos en lote, junta imágenes en un PDF o comprime en .zip para enviar. Úsala cuando pidan renombrar muchos archivos, pasar fotos a PDF o comprimir algo.
---

## Objetivo

Hacer en segundos lo que a mano toma una tarde, mostrando antes cómo va a quedar y sin tocar los originales salvo al renombrar.

## Cuándo usarla / cuándo no

- Sí: «renombra las fotos del viaje con la fecha», «junta estos escaneos en un PDF», «comprime la carpeta para mandarla por correo».
- No: ordenar en carpetas (usa ordenar-carpetas), editar fotos (recortar, filtros), convertir videos.

## Qué reunir antes

- La carpeta y qué archivos (todos, solo .jpg, los de hoy…).
- Para renombrar: el patrón que quiere. Si no lo dice, propón 3 de references/patrones-de-nombre.md.
- Para PDF: el orden de las páginas (por nombre, por fecha) y el nombre del PDF.
- El sistema operativo (sys_info) para elegir el comando de references/comandos-por-sistema.md.

## Proceso

### Renombrar en lote

1. fs_find con el patrón para listar los archivos; ordénalos como corresponda (fecha de modificación con fs_info si el patrón usa fecha).
2. Muestra los 3 primeros y el último como «antes → después», y el total.
   Verifica: ningún nombre nuevo choca con otro; si choca, agrega « 02», « 03».
3. Espera el sí.
4. fs_move de a uno. Si falla uno, sigue con los demás y anótalo.
5. fs_list para comprobar y di cuántos renombraste y cuáles fallaron.

### Imágenes a PDF o comprimir

1. Explica en una frase lo que vas a hacer y dónde quedará el resultado.
2. Arma el comando de references/comandos-por-sistema.md con las rutas entre comillas. La app pide el permiso para sh_run.
3. Verifica con fs_info que el archivo existe y que su tamaño tiene sentido (un PDF de 20 fotos no pesa 2 KB).
4. Di dónde quedó, cuánto pesa y, si es para correo, si pasa de 20 MB (la mayoría de correos no lo acepta).

## Formato de salida

- Renombrar: vista previa «antes → después» (4 filas) + total; al final, «Renombré 87 de 87».
- PDF / zip: «Listo: Escaneos.pdf (12 páginas, 3,4 MB) en Documentos.»

## Reglas

- Nunca reemplaces ni borres originales: el PDF o el zip se crean al lado.
- No cambies la extensión al renombrar.
- Nada de comandos con borrado, ni con rutas que no sean las de la persona.
- Si son más de 500 archivos, avisa antes y pide confirmación.

## Errores comunes

- Fechas de las fotos: la fecha de modificación puede ser la de copia, no la de la foto. Si todas tienen la misma fecha, dilo y propone numerar.
- Comprimir JPG o MP4 casi no reduce el tamaño: dilo para no crear expectativas.
- Rutas con espacios o tildes sin comillas en el comando.

## Recursos

- references/patrones-de-nombre.md: patrones listos y cómo armarlos. Léelo en «Qué reunir antes» si no hay patrón.
- references/comandos-por-sistema.md: comandos de PDF y zip para Windows, macOS y Linux. Léelo antes de usar sh_run.
