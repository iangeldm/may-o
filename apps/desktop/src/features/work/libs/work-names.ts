/** Las herramientas del agente del PC: deciden ellas mismas si piden permiso. */
export function isWorkTool(name: string): boolean {
  return /^(fs|sh|sys)_/.test(name) || name === "apply_patch" || name === "lsp"
}
