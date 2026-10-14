// Los .md del motor se importan como texto (vitest.config.mts aquí; next.config.ts en el escritorio).
declare module "*.md" {
  const text: string
  export default text
}
