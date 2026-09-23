// Cómo se muestran los tokens y el costo en toda la app (contador y pestaña Uso).

/** 950 → "950", 1250 → "1.3k", 12400 → "12k", 1048576 → "1M". */
export function formatTokens(tokens: number): string {
  if (tokens < 1000) return String(tokens)
  if (tokens >= 1_000_000) return `${oneDecimal(tokens / 1_000_000)}M`

  const thousands = tokens / 1000
  if (thousands < 10) return `${oneDecimal(thousands)}k`
  return `${Math.round(thousands)}k`
}

/** 0 → "$0.00", 0.0034 → "$0.0034", 1.5 → "$1.50". */
export function formatCost(cost: number): string {
  if (cost > 0 && cost < 0.01) return `$${cost.toFixed(4)}`
  return `$${cost.toFixed(2)}`
}

/** 1.25 → "1.3", 2.0 → "2". */
function oneDecimal(value: number): string {
  return value.toFixed(1).replace(/\.0$/, "")
}
