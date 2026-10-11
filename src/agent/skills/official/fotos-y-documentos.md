---
name: fotos-y-documentos
description: Renombrar en lote, convertir a PDF o comprimir para enviar
---

Renombrar en lote:

1. Lista los archivos (fs_find con el patrón) y muestra 3 ejemplos de cómo quedarían los nombres (por fecha "2026-10-07 Viaje 01.jpg", por número, por un prefijo).
2. Espera el sí. Renombra con fs_move de a uno; si un nombre ya existe, agrega un número.
3. Verifica con fs_list y di cuántos renombraste.

Convertir a PDF o comprimir:

- Para imágenes a PDF o comprimir en .zip usa sh_run con PowerShell (Compress-Archive para .zip). Explica en una frase qué vas a hacer antes; el permiso lo pide la app.
- Deja el resultado junto a los originales (no los reemplaces) y di dónde quedó y cuánto pesa.
