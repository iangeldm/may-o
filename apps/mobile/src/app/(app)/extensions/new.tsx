import { useLocalSearchParams } from "expo-router"
import { NewPluginScreen } from "@/features/plugins/sections/plugin-editor-screen"

export default function NewPlugin() {
  const { kind, mode } = useLocalSearchParams<{
    kind?: string
    mode?: string
  }>()
  return (
    <NewPluginScreen
      key={`${kind}-${mode}`}
      kind={kind}
      mode={mode}
    />
  )
}
