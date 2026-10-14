import { useLocalSearchParams } from "expo-router"
import { RemoteConversationScreen } from "@/features/remote"

export default function RemoteThread() {
  const { id } = useLocalSearchParams<{ id: string }>()
  return (
    <RemoteConversationScreen
      key={id}
      id={id}
    />
  )
}
