import { useLocalSearchParams } from "expo-router"
import { SavedChatScreen } from "@/features/chat/sections/chat-screen"

export default function SavedChat() {
  const { id } = useLocalSearchParams<{ id: string }>()
  return (
    <SavedChatScreen
      key={id}
      id={id}
    />
  )
}
