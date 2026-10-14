import {
  BookOpenIcon,
  BriefcaseIcon,
  CalendarIcon,
  ChartColumnIcon,
  CodeIcon,
  DatabaseIcon,
  FileTextIcon,
  GlobeIcon,
  GraduationCapIcon,
  LanguagesIcon,
  MailIcon,
  MegaphoneIcon,
  PaletteIcon,
  PenLineIcon,
  ScaleIcon,
  SearchIcon,
  SparklesIcon,
  TargetIcon,
  WalletIcon,
  WorkflowIcon,
  WrenchIcon
} from "lucide-react"
import type { IconName } from "../libs/catalog"

const ICONS: Record<IconName, typeof SparklesIcon> = {
  sparkles: SparklesIcon,
  pen: PenLineIcon,
  languages: LanguagesIcon,
  code: CodeIcon,
  search: SearchIcon,
  globe: GlobeIcon,
  book: BookOpenIcon,
  briefcase: BriefcaseIcon,
  "graduation-cap": GraduationCapIcon,
  database: DatabaseIcon,
  calendar: CalendarIcon,
  mail: MailIcon,
  chart: ChartColumnIcon,
  wrench: WrenchIcon,
  megaphone: MegaphoneIcon,
  wallet: WalletIcon,
  palette: PaletteIcon,
  target: TargetIcon,
  workflow: WorkflowIcon,
  scale: ScaleIcon,
  "file-text": FileTextIcon
}

export function PluginIcon({
  name,
  size = "md"
}: {
  name: string
  size?: "md" | "lg"
}) {
  const Icon = ICONS[name as IconName] ?? SparklesIcon
  const box = size === "lg" ? "size-14 rounded-2xl" : "size-10 rounded-xl"
  const glyph = size === "lg" ? "size-6" : "size-5"

  return (
    <span className={`grid shrink-0 place-items-center bg-muted ${box}`}>
      <Icon className={glyph} />
    </span>
  )
}
