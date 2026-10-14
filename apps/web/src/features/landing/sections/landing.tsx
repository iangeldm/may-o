import { Closing } from "../components/closing"
import { DailySection } from "../components/daily/daily-section"
import { DesktopSection } from "../components/desktop/desktop-section"
import { Hero } from "../components/hero/hero"
import { KeysSection } from "../components/keys-section"
import { ModelsSection } from "../components/models/models-section"
import { TwoModes } from "../components/modes/two-modes"
import { RoadmapSection } from "../components/roadmap-section"
import { ServerSection } from "../components/server-section"
import { SiteFooter } from "../components/site-footer"
import { SiteHeader } from "../components/site-header"
import { SurfacesSection } from "../components/surfaces-section"
import { TerminalSection } from "../components/terminal-section"
import { WorkspaceSection } from "../components/workspace/workspace-section"

// Las bandas alternan papel y estante (bg-sidebar); el orden cuenta la historia.
export function Landing() {
  return (
    <>
      <SiteHeader />
      <main>
        <Hero />
        <SurfacesSection />
        <TwoModes />
        <ModelsSection />
        <DailySection />
        <WorkspaceSection />
        <DesktopSection />
        <TerminalSection />
        <ServerSection />
        <KeysSection />
        <RoadmapSection />
        <Closing />
      </main>
      <SiteFooter />
    </>
  )
}
