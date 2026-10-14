"use server"

import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { api } from "@/libs/api/server"
import { clearSession } from "@/libs/session"

export async function signOut(): Promise<void> {
  await api.post("/auth/sign-out").catch(() => undefined)
  await clearSession()
  redirect(SITE.routes.signIn)
}
