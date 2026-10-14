/** 0.004 → "$0.0040", 1.5 → "$1.50". Copia de may-o-desktop/src/libs/format.ts. */
export function formatCost(cost: number): string {
  if (cost > 0 && cost < 0.01) return `$${cost.toFixed(4)}`
  return `$${cost.toFixed(2)}`
}

/** "1 herramienta", "3 herramientas". Copia de may-o-desktop/src/libs/format.ts. */
export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`
}
