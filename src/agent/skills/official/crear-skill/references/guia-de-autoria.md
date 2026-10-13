# Guía de autoría de skills (formato v2)

## Tres niveles

1. **Índice** (siempre en el prompt): nombre + descripción. Decide si la skill se carga.
2. **Cuerpo** (load_skill): el procedimiento. Debe bastar para el caso común.
3. **Archivos** (read_skill_file): conocimiento de consulta. Se leen solo cuando el proceso lo pide.

Cuanto más arriba, más corto y más caro: cada palabra del índice se paga en todas las conversaciones.

## Nombre

- 2–4 palabras, minúsculas, guiones: `cierre-de-mes`, `revisar-contrato`.
- La tarea, no la herramienta (`informe-ventas`, no `usar-excel`).

## Descripción (≤ 200 caracteres)

Fórmula: **[Qué hace y qué entrega]. Úsala cuando [situaciones / palabras de la persona].**

- Bien: «Arma el informe mensual de ventas desde los CSV de la tienda, con gráfico y comparación con el mes anterior. Úsala cuando pidan el cierre o el informe del mes.»
- Mal: «Skill de ventas.» (no dice qué ni cuándo) · «Úsala siempre que haya números.» (se dispara de más)

## Secciones del cuerpo

| Sección                        | Qué lleva                                                                              |
| ------------------------------ | -------------------------------------------------------------------------------------- |
| `## Objetivo`                  | El resultado bueno en 1–2 frases                                                       |
| `## Cuándo usarla / cuándo no` | Ejemplos de pedidos; y qué skill o camino usar si no es esta                           |
| `## Qué reunir antes`          | Datos que faltan y cómo obtenerlos (preguntar solo lo que cambia el resultado)         |
| `## Proceso`                   | Pasos numerados, imperativos, con herramientas concretas y **Verifica:** donde importa |
| `## Formato de salida`         | Cómo se entrega (plantilla, largo, versión para voz)                                   |
| `## Reglas`                    | Seguridad, permisos, lo que nunca se hace, cuándo detenerse y preguntar                |
| `## Errores comunes`           | Lo que suele salir mal y cómo evitarlo                                                 |
| `## Recursos`                  | Cada archivo: qué tiene y en qué paso leerlo                                           |

Obligatorias para pasar la revisión: Proceso, Formato de salida y Reglas.

## Archivos de apoyo

| Carpeta       | Para                                                         | Ejemplo                                 |
| ------------- | ------------------------------------------------------------ | --------------------------------------- |
| `references/` | Conocimiento: criterios, tablas, listas de chequeo, fórmulas | `references/criterios-de-aprobacion.md` |
| `templates/`  | Forma exacta de la salida                                    | `templates/informe.md`                  |
| `examples/`   | Un caso resuelto, entrada → salida                           | `examples/caso-tipico.md`               |

- Nombres en minúsculas con guiones; extensiones `.md`, `.txt`, `.csv`, `.json`, `.yaml`.
- Cada archivo citado en el cuerpo con su ruta exacta; ningún archivo sin citar.
- Un archivo = un tema; hasta 12 por skill.

## Grados de libertad

- Tarea frágil (borrar, enviar, pagar, formatos estrictos): pasos exactos y reglas duras.
- Tarea creativa o de criterio: principios y ejemplos, no un guion rígido.

## Lista final

- [ ] La descripción dice qué y cuándo.
- [ ] Un desconocido podría seguir el proceso sin esta conversación.
- [ ] Cada paso importante tiene cómo verificarse.
- [ ] Las reglas cubren lo peligroso.
- [ ] Lo largo está en archivos y el cuerpo dice cuándo leerlos.
- [ ] Sin secretos ni datos personales.
