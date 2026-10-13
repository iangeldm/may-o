# Patrones de nombre

Propón 3 según lo que sean los archivos. Números con ceros a la izquierda según el total (01–99, 001–999) para que se ordenen bien.

| Para               | Patrón                          | Ejemplo                             |
| ------------------ | ------------------------------- | ----------------------------------- |
| Fotos de un evento | `{fecha} {evento} {n}`          | `2026-10-07 Viaje Cartagena 01.jpg` |
| Fotos sin evento   | `{fecha} {hora}`                | `2026-10-07 14-32-05.jpg`           |
| Escaneos o páginas | `{documento} - página {n}`      | `Contrato arriendo - página 03.pdf` |
| Facturas           | `{fecha} {proveedor} {número}`  | `2026-09-30 Claro 458712.pdf`       |
| Entregas de clase  | `{materia} - {tema} - {nombre}` | `Física - Taller 2 - Ana Ruiz.docx` |
| Versiones          | `{nombre} v{n}`                 | `Logo v03.png`                      |

## Reglas

- Fecha siempre `AAAA-MM-DD`: se ordena sola y no se confunde día con mes.
- Hora con guiones (`14-32-05`), nunca dos puntos: Windows no los acepta.
- Prohibidos en nombres: `\ / : * ? " < > |`. Quítalos o cámbialos por guion.
- Máximo ~80 caracteres; sin espacios al final ni punto final antes de la extensión.
- Conserva la extensión original en minúsculas (`.JPG` → `.jpg` solo si la persona acepta).
- Si dos archivos quedan iguales, agrega ` 02`, ` 03` (nunca sobrescribas).
