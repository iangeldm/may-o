import { SubmitButton } from "@/components/form/submit-button"
import type { Profile } from "@/types/profile"
import { signOut } from "../../actions/sign-out"
import { TabSection } from "./tab-section"

export function AccountTab({ profile }: { profile: Profile }) {
  return (
    <TabSection
      title="Sesión"
      description={`Entraste como ${profile.email}.`}
    >
      <form action={signOut}>
        <SubmitButton>Cerrar sesión</SubmitButton>
      </form>
    </TabSection>
  )
}
