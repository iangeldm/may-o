import { useLocalSearchParams } from "expo-router"
import { PluginScreen } from "@/features/plugins/sections/plugin-screens"

export default function Plugin() {
  const { slug } = useLocalSearchParams<{ slug: string }>()
  return (
    <PluginScreen
      key={slug}
      slug={slug}
    />
  )
}
