import { memo, useMemo } from "react"
import { Linking, StyleSheet } from "react-native"
import MarkdownView from "react-native-markdown-display"
import { FONTS, type Palette, RADIUS, sans, useTheme } from "@/theme"

/*
 * Las respuestas en Markdown, con las reglas de `.markdown` y `.code-frame` de
 * la web (globals.css): código en el estante sin bordes, tablas sin marco,
 * citas con una línea de tinta.
 */

function markdownStyles(colors: Palette) {
  return StyleSheet.create({
    body: {
      color: colors.foreground,
      fontFamily: FONTS.regular,
      fontSize: 16,
      lineHeight: 26
    },
    paragraph: { marginTop: 0, marginBottom: 16 },
    heading1: {
      fontFamily: sans(600),
      fontSize: 24,
      lineHeight: 32,
      marginBottom: 12
    },
    heading2: {
      fontFamily: sans(600),
      fontSize: 20,
      lineHeight: 28,
      marginBottom: 12
    },
    heading3: {
      fontFamily: sans(600),
      fontSize: 18,
      lineHeight: 26,
      marginBottom: 8
    },
    heading4: {
      fontFamily: sans(600),
      fontSize: 16,
      lineHeight: 24,
      marginBottom: 8
    },
    strong: { fontFamily: sans(600) },
    em: { fontStyle: "italic" },
    link: {
      color: colors.foreground,
      textDecorationLine: "underline"
    },
    bullet_list: { marginBottom: 16 },
    ordered_list: { marginBottom: 16 },
    list_item: { marginBottom: 4 },
    code_inline: {
      fontFamily: FONTS.mono,
      fontSize: 14,
      backgroundColor: colors.muted,
      color: colors.foreground,
      borderRadius: RADIUS.md,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderWidth: 0
    },
    fence: {
      fontFamily: FONTS.mono,
      fontSize: 13,
      lineHeight: 22,
      backgroundColor: colors.sidebar,
      color: colors.foreground,
      borderRadius: RADIUS.xl,
      borderWidth: 0,
      padding: 16,
      marginBottom: 16
    },
    code_block: {
      fontFamily: FONTS.mono,
      fontSize: 13,
      lineHeight: 22,
      backgroundColor: colors.sidebar,
      color: colors.foreground,
      borderRadius: RADIUS.xl,
      borderWidth: 0,
      padding: 16,
      marginBottom: 16
    },
    blockquote: {
      backgroundColor: "transparent",
      borderLeftWidth: 1,
      borderLeftColor: colors.foreground,
      paddingLeft: 16,
      paddingVertical: 0,
      marginLeft: 0,
      marginBottom: 16
    },
    table: { borderWidth: 0, marginBottom: 16 },
    thead: {},
    tr: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      flexDirection: "row"
    },
    th: {
      flex: 1,
      paddingHorizontal: 12,
      paddingBottom: 8,
      fontFamily: sans(500),
      fontSize: 12,
      color: colors.mutedForeground
    },
    td: { flex: 1, paddingHorizontal: 12, paddingVertical: 10 },
    hr: {
      backgroundColor: colors.border,
      height: StyleSheet.hairlineWidth,
      marginVertical: 16
    }
  })
}

/** Una respuesta en Markdown. Se memoriza: mientras llega, solo cambia la última. */
export const Markdown = memo(function Markdown({ text }: { text: string }) {
  const { colors } = useTheme()
  const style = useMemo(() => markdownStyles(colors), [colors])

  return (
    <MarkdownView
      style={style}
      onLinkPress={(url) => {
        Linking.openURL(url).catch(() => {})
        return false
      }}
    >
      {text}
    </MarkdownView>
  )
})
