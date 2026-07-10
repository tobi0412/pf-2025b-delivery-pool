import { NextResponse } from "next/server"
import type { AuthSession } from "@/lib/supabase/browser-auth-types"
import {
  buildClearRefreshTokenCookie,
  buildRefreshTokenCookie,
  clearServerSession,
  hydrateSessionFromRefreshToken,
  readRefreshTokenFromCookies,
} from "@/lib/supabase/server-session"

function sessionResponse(session: AuthSession | null, init?: ResponseInit) {
  return NextResponse.json({ session }, init)
}

export async function GET() {
  const refreshToken = await readRefreshTokenFromCookies()
  if (!refreshToken) {
    return sessionResponse(null)
  }

  const session = await hydrateSessionFromRefreshToken(refreshToken)
  if (!session) {
    const response = sessionResponse(null)
    response.cookies.set(buildClearRefreshTokenCookie())
    return response
  }

  const response = sessionResponse(session)
  if (session.refresh_token !== refreshToken) {
    response.cookies.set(buildRefreshTokenCookie(session.refresh_token))
  }
  return response
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Partial<AuthSession> | null
  const access_token = typeof body?.access_token === "string" ? body.access_token : null
  const refresh_token = typeof body?.refresh_token === "string" ? body.refresh_token : null

  if (!access_token || !refresh_token) {
    return NextResponse.json({ error: "Sesión inválida" }, { status: 400 })
  }

  const session: AuthSession = {
    access_token,
    refresh_token,
    expires_in: typeof body?.expires_in === "number" ? body.expires_in : undefined,
    expires_at: typeof body?.expires_at === "number" ? body.expires_at : undefined,
    token_type: typeof body?.token_type === "string" ? body.token_type : undefined,
    user: body?.user && typeof body.user === "object" ? body.user : undefined,
  }

  const response = sessionResponse(session)
  response.cookies.set(buildRefreshTokenCookie(refresh_token))
  return response
}

export async function DELETE() {
  await clearServerSession()
  const response = sessionResponse(null)
  response.cookies.set(buildClearRefreshTokenCookie())
  return response
}
