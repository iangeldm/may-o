"use server"

import { getAccessToken } from "./session"

/**
 * El token para los streams del navegador cuando el suyo venció: lo renueva
 * en el servidor (que sí puede guardar las cookies) y lo devuelve.
 */
export async function freshAccessToken(): Promise<string | null> {
  return getAccessToken()
}
