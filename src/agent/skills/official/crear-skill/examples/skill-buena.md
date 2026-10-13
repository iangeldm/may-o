# Ejemplo: una skill personal bien hecha

Carpeta: `facturas-del-mes/`

## SKILL.md

```markdown
---
name: facturas-del-mes
description: Junta las facturas del mes desde Descargas y el correo, las renombra y arma la tabla para el contador. Úsala cuando pidan las facturas del mes o preparar lo del contador.
---

## Objetivo

Una carpeta «Facturas AAAA-MM» con todas las facturas del mes renombradas y un resumen en CSV listo para enviar al contador.

## Cuándo usarla / cuándo no

- Sí: «prepara las facturas de septiembre», «¿qué le mando al contador?».
- No: pagar facturas o declarar impuestos.

## Qué reunir antes

- El mes (por defecto, el anterior).
- Si el correo está conectado, buscar también ahí.

## Proceso

1. Busca PDF del mes en Descargas con nombres que contengan «factura», «invoice» o un NIT (fs_find + fs_info para la fecha).
2. Si hay conector de correo, busca adjuntos «factura» del mes y descárgalos a la misma carpeta.
3. Crea «Documentos/Facturas AAAA-MM» y mueve ahí los PDF (fs_mkdir, fs_move).
4. Renombra cada uno como `AAAA-MM-DD Proveedor Número.pdf` con references/proveedores.md.
   Verifica: ningún archivo quedó con el nombre original.
5. Arma `resumen.csv` con templates/resumen.csv (fecha, proveedor, número, valor si se lee en el PDF).
6. Muestra el total de facturas y la suma, y lo que no se pudo leer.

## Formato de salida

«Listo: 14 facturas en Documentos/Facturas 2026-09, total $3.420.000. No pude leer el valor de 2.»

## Reglas

- Nunca envíes el correo al contador sin el sí.
- No abras enlaces de correos para «descargar factura»: solo adjuntos.
- Valores que no leíste con seguridad quedan vacíos, no estimados.

## Errores comunes

- Duplicados (misma factura en Descargas y en el correo): compara número y proveedor.

## Recursos

- references/proveedores.md: cómo reconocer a cada proveedor por su NIT o remitente. Léelo en el paso 4.
- templates/resumen.csv: columnas del resumen. Úsalo en el paso 5.
```

## Por qué es buena

- La descripción tiene qué entrega y las palabras con que se pide.
- Cada paso nombra herramientas y hay verificación donde importa.
- Reglas claras en lo peligroso (enviar, enlaces).
- Lo que cambia con el tiempo (lista de proveedores) está en un archivo, no en el cuerpo.
