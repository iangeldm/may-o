import type { ModelInfo } from "@/libs/ai/models"
import { listModels } from "@/libs/ai/provider-models"
import { ProfileModel } from "@/models/profile.model"
import { BaseService } from "./base.service"
import { CredentialService } from "./credential.service"

/** Los modelos que puede usar quien llama. */
export class ModelService extends BaseService {
  /** De todas sus claves. `failed`: proveedores que no respondieron. */
  async list(): Promise<{ models: ModelInfo[]; failed: string[] }> {
    const [profile, credentials] = await Promise.all([
      this.model(ProfileModel).find(),
      new CredentialService(this.auth).list()
    ])
    if (!profile) return { models: [], failed: [] }

    return listModels(credentials, profile.show_paid_models)
  }
}
