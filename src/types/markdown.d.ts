// Los .md del agente se importan como texto (next.config.ts, vitest.config.mts).
declare module "*.md" {
  const text: string
  export default text
}
