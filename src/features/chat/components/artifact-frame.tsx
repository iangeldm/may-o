import { Linking } from "react-native"
import { WebView } from "react-native-webview"

/**
 * La página de un artefacto en un WebView. Como el iframe de la web: un html
 * corre su JavaScript; un documento, no. Los enlaces abren fuera de la app.
 */
export function ArtifactFrame({
  html,
  scripts,
  title
}: {
  html: string
  scripts: boolean
  title: string
}) {
  return (
    <WebView
      accessibilityLabel={title}
      originWhitelist={["*"]}
      source={{ html }}
      javaScriptEnabled={scripts}
      domStorageEnabled={false}
      setSupportMultipleWindows={false}
      onShouldStartLoadWithRequest={(request) => {
        if (request.url === "about:blank" || request.url.startsWith("data:")) {
          return true
        }
        Linking.openURL(request.url).catch(() => {})
        return false
      }}
      style={{ flex: 1, backgroundColor: "transparent" }}
    />
  )
}
