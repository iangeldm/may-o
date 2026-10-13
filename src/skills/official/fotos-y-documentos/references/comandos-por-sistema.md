# Comandos por sistema

Siempre rutas completas entre comillas. Crea el resultado al lado de los originales. Comprueba antes con sys_info qué sistema es.

## Comprimir en .zip

**Windows (PowerShell):**

```powershell
Compress-Archive -Path "C:\Users\ana\Fotos\Viaje\*" -DestinationPath "C:\Users\ana\Fotos\Viaje.zip"
```

Si el .zip ya existe, falla: elige otro nombre («Viaje (2).zip»), no uses `-Force`.

**macOS / Linux:**

```bash
cd "/Users/ana/Fotos" && zip -r "Viaje.zip" "Viaje"
```

En macOS también sirve `ditto -c -k --keepParent "Viaje" "Viaje.zip"` (conserva tildes en los nombres).

## Imágenes a un PDF

**Windows:** no trae una herramienta de línea de comandos para esto. Opciones, en orden:

1. Si `magick` existe (`Get-Command magick`): `magick "C:\…\*.jpg" "C:\…\Escaneos.pdf"`.
2. Si no, abre las imágenes seleccionadas con «Imprimir» → «Microsoft Print to PDF» y explica los 3 clics; no instales nada sin permiso.

**macOS:** con Python del sistema no hay librerías; usa la app Vista Previa (abrir todas, Archivo → Exportar como PDF) o, si existe `magick`, el mismo comando de arriba.

**Linux:** `img2pdf` (si existe) es el mejor: `img2pdf *.jpg -o "Escaneos.pdf"`. Si no, `magick` o `convert` de ImageMagick.

Orden de páginas: el comodín ordena por nombre. Si el orden debe ser otro, renombra primero con números (`01`, `02`…).

## Tamaños de referencia

- Correo: casi siempre máximo 20–25 MB por mensaje.
- WhatsApp: documentos hasta 2 GB; fotos se recomprimen.
- Un JPG de celular pesa 2–5 MB; un PDF de 20 fotos sin reducir, 40–100 MB. Si es para correo, avisa y ofrece reducir (con `magick … -resize 2000x2000 -quality 80`).
