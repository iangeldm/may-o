/*
 * Funnel Display para la marca y los títulos; Funnel Sans para todo lo demás
 * (DESIGN.md → Typography). En React Native cada peso es su propia familia
 * (las carga `useFonts` en `app/_layout.tsx`). Windows: `fonts.windows.ts`.
 */
export const FONTS = {
  display: "FunnelDisplay_600SemiBold",
  regular: "FunnelSans_400Regular",
  medium: "FunnelSans_500Medium",
  semibold: "FunnelSans_600SemiBold",
  bold: "FunnelSans_700Bold",
  mono: "monospace"
} as const
