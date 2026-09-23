import { signOut } from "../../actions/sign-out"
import type { Profile } from "../../types"
import { SubmitButton } from "../forms/submit-button"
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
