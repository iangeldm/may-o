import type { Request, Response } from "express"
import { ENV } from "@/config/env"
import { SITE } from "@/config/site"
import { safeAppReturn } from "@/libs/mcp/app-return"
import { readBearerToken } from "@/middlewares/auth.middleware"
import { AuthModel } from "@/models/auth.model"

const { oauthCookie: COOKIE, oauthCookieSeconds, authCallback } = SITE.server
const NO_SESSION = "Tu sesión terminó. Vuelve a iniciar sesión."

/*
 * /api/auth: la sesión de los tres clientes. Responden `{ session }` (o
 * `{ error }` / `{ info }`, como un formulario). Google va y vuelve por aquí:
 * al final redirige al cliente con la sesión en el fragmento
 * (`#access_token=…`), que nunca llega a ningún servidor ni queda en registros.
 */
export class AuthController {
  /** POST /api/auth/sign-in */
  static async signIn(req: Request, res: Response) {
    const email = req.body.email.trim()
    const { password } = req.body
    const fields = { email }

    if (!email || !password) {
      return res.json({ error: "Escribe tu correo y tu contraseña.", fields })
    }

    const { session } = await AuthModel.signIn(email, password)
    if (!session) {
      return res.json({
        error: "El correo o la contraseña no son correctos.",
        fields
      })
    }
    res.json({ session })
  }

  /** POST /api/auth/sign-up — si Supabase pide confirmar el correo, aún no hay sesión. */
  static async signUp(req: Request, res: Response) {
    const fullName = req.body.fullName.trim()
    const email = req.body.email.trim()
    const { password, acceptTerms } = req.body
    const fields = { fullName, email }
    const { passwordMinLength } = SITE.limits.account

    if (!fullName || !email || !password) {
      return res.json({
        error: "Completa tu nombre, tu correo y una contraseña.",
        fields
      })
    }
    // La Ley 1581 pide una autorización previa y expresa: sin ella no hay cuenta.
    if (!acceptTerms) {
      return res.json({
        error:
          "Para crear la cuenta acepta los términos y la política de tratamiento de datos.",
        fields
      })
    }
    if (password.length < passwordMinLength) {
      return res.json({
        error: `La contraseña debe tener al menos ${passwordMinLength} caracteres.`,
        fields
      })
    }

    const { session, error } = await AuthModel.signUp(email, password, fullName)
    if (error?.message.includes("already registered")) {
      return res.json({ error: "Ya existe una cuenta con ese correo.", fields })
    }
    if (error?.status === 429) {
      return res.json({
        error: "Hay muchos registros seguidos. Espera unos minutos.",
        fields
      })
    }
    if (error) {
      return res.json({
        error: "No pudimos crear la cuenta. Intenta de nuevo.",
        fields
      })
    }
    if (!session) {
      return res.json({ info: "Revisa tu correo para confirmar la cuenta." })
    }
    res.json({ session })
  }

  /** POST /api/auth/refresh — 401 si la sesión ya no sirve. */
  static async refresh(req: Request, res: Response) {
    const session = await AuthModel.refresh(req.body.refreshToken)
    if (!session) return res.status(401).json({ error: NO_SESSION })
    res.json({ session })
  }

  /** POST /api/auth/sign-out (con el Bearer de la sesión que se cierra). */
  static async signOut(req: Request, res: Response) {
    const token = readBearerToken(req)
    if (token) await AuthModel.signOut(token)
    res.json({})
  }

  /**
   * GET /api/auth/google?returnTo= — abre Google. `returnTo` es adónde vuelve
   * la sesión: una dirección de `ALLOWED_ORIGINS` o un esquema de la app. El
   * verificador PKCE se guarda en una cookie hasta que Google vuelve.
   */
  static async google(req: Request, res: Response) {
    const returnTo = safeAppReturn(String(req.query.returnTo ?? ""))
    if (!returnTo) {
      return res
        .status(400)
        .type("text/plain")
        .send("No sabemos a dónde volver.")
    }

    const start = await AuthModel.startGoogle(
      `${ENV.PUBLIC_URL}${authCallback}`
    )
    if (!start) return res.redirect(`${returnTo}#error=google`)

    const state = JSON.stringify({ verifier: start.verifier, returnTo })
    res.cookie(COOKIE, Buffer.from(state).toString("base64url"), {
      httpOnly: true,
      sameSite: "lax",
      secure: ENV.PUBLIC_URL.startsWith("https://"),
      maxAge: oauthCookieSeconds * 1000,
      path: authCallback
    })
    res.redirect(start.url)
  }

  /**
   * GET /api/auth/callback?code= — Google volvió: sesión y de vuelta al
   * cliente. Una cuenta nueva aceptó los términos con el aviso junto al
   * botón: aquí se guarda esa prueba (Ley 1581).
   */
  static async callback(req: Request, res: Response) {
    const state = readGoogleCookie(req)
    res.clearCookie(COOKIE, { path: authCallback })
    if (!state) {
      return res
        .status(400)
        .type("text/plain")
        .send("La sesión caducó. Vuelve a entrar con Google.")
    }

    const code = String(req.query.code ?? "")
    const session = code
      ? await AuthModel.finishGoogle(code, state.verifier)
      : null
    if (!session) return res.redirect(`${state.returnTo}#error=google`)

    await AuthModel.acceptTerms(session, SITE.legal.version)
    const values = new URLSearchParams({
      access_token: session.accessToken,
      refresh_token: session.refreshToken,
      expires_at: String(session.expiresAt)
    })
    res.redirect(`${state.returnTo}#${values}`)
  }
}

/** La cookie de "Entrar con Google", o `null` si no está o no se entiende. */
function readGoogleCookie(
  req: Request
): { verifier: string; returnTo: string } | null {
  const raw = (req.headers.cookie ?? "")
    .split(";")
    .map((item) => item.trim())
    .find((item) => item.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1)
  if (!raw) return null
  try {
    const state = JSON.parse(
      Buffer.from(decodeURIComponent(raw), "base64url").toString()
    )
    const returnTo = safeAppReturn(state.returnTo)
    return state.verifier && returnTo
      ? { verifier: state.verifier, returnTo }
      : null
  } catch {
    return null
  }
}
