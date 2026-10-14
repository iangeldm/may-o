// Los .md se importan como texto (next.config.ts, vitest.config.mts): el CHANGELOG y los del motor.
declare module "*.md" {
  const text: string
  export default text
}
