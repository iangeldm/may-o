/** Un cambio que se puede deshacer, tal como se le muestra a la persona. */
export interface UndoPreview {
  /** Lo que vuelve a como estaba ("Restaura app.ts", "Quita Facturas"). */
  changes: string[]
  /** Lo que no se puede deshacer (comandos, archivos muy pesados). */
  notes: string[]
}
