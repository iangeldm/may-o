import { useLocalSearchParams } from "expo-router"
import { ProjectDetailScreen } from "@/features/projects/sections/project-detail-screen"

export default function ProjectDetail() {
  const { id } = useLocalSearchParams<{ id: string }>()
  return (
    <ProjectDetailScreen
      key={id}
      id={id}
    />
  )
}
