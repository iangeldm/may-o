import { Closing } from "../components/closing"
import { DailySection } from "../components/daily/daily-section"
import { Hero } from "../components/hero/hero"
import { KeysSection } from "../components/keys-section"
import { ModelsSection } from "../components/models/models-section"
import { TwoModes } from "../components/modes/two-modes"
import { RoadmapSection } from "../components/roadmap/roadmap-section"
import { SiteFooter } from "../components/site-footer"
import { SiteHeader } from "../components/site-header"

/** La landing: junta las secciones en el orden de la historia. */
export function Landing() {
  return (
    <>
      <SiteHeader />
      <main>
        <Hero />
        <TwoModes />
        <ModelsSection />
        <DailySection />
        <KeysSection />
        <RoadmapSection />
        <Closing />
      </main>
      <SiteFooter />
    </>
  )
}
