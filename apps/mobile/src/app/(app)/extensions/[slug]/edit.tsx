import { useLocalSearchParams } from "expo-router"
import { EditPluginScreen } from "@/features/plugins/sections/plugin-editor-screen"

export default function EditPlugin() {
  const { slug } = useLocalSearchParams<{ slug: string }>()
  return (
    <EditPluginScreen
      key={slug}
      slug={slug}
    />
  )
}
