import { createClient } from "@supabase/supabase-js"
import { NextResponse } from "next/server"
import { APP_ROLE_BUSINESS } from "@/lib/auth-roles"

type BusinessPayload = {
  name: string
  address: string
  email: string
  phone: string
  payout_cbu?: string | null
  payout_alias?: string | null
  latitude?: number | null
  longitude?: number | null
}

export async function POST(req: Request) {
  const internalSecret = process.env.INTERNAL_COMMERCE_REGISTRATION_SECRET?.trim()
  if (!internalSecret) {
    return NextResponse.json({ error: "Falta INTERNAL_COMMERCE_REGISTRATION_SECRET en el servidor." }, { status: 500 })
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
  if (!supabaseUrl || !anonKey) {
    return NextResponse.json({ error: "Falta configuración de Supabase (URL o anon key)." }, { status: 500 })
  }

  let body: {
    email?: string
    password?: string
    business?: BusinessPayload
    pool_id?: number
  }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 })
  }

  const email = typeof body.email === "string" ? body.email.trim() : ""
  const password = typeof body.password === "string" ? body.password : ""
  const b = body.business
  if (!email || !password || !b || typeof b !== "object") {
    return NextResponse.json({ error: "Faltan email, contraseña o datos del comercio." }, { status: 400 })
  }
  const name = typeof b.name === "string" ? b.name.trim() : ""
  const address = typeof b.address === "string" ? b.address.trim() : ""
  const bizEmail = typeof b.email === "string" ? b.email.trim() : ""
  const phone = typeof b.phone === "string" ? b.phone.trim() : ""
  const payoutCbu = typeof b.payout_cbu === "string" ? b.payout_cbu.replace(/\s+/g, "") : ""
  const payoutAlias = typeof b.payout_alias === "string" ? b.payout_alias.trim() : ""
  if (!name || !address || !bizEmail || !phone || !payoutCbu) {
    return NextResponse.json({ error: "Completá nombre, dirección, email, teléfono y CBU del comercio." }, { status: 400 })
  }
  if (!/^\d{22}$/.test(payoutCbu)) {
    return NextResponse.json({ error: "El CBU debe tener 22 dígitos." }, { status: 400 })
  }

  const poolId = typeof body.pool_id === "number" ? body.pool_id : undefined

  const latRaw = b.latitude
  const lonRaw = b.longitude
  const latitude = typeof latRaw === "number" && Number.isFinite(latRaw) ? latRaw : undefined
  const longitude = typeof lonRaw === "number" && Number.isFinite(lonRaw) ? lonRaw : undefined

  const vercel = process.env.NEXT_PUBLIC_VERCEL_URL?.trim()
  const siteOrigin =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    (vercel ? `https://${vercel}` : "http://localhost:3000")
  const emailRedirectTo =
    process.env.NEXT_PUBLIC_AUTH_REDIRECT_URL?.trim() ||
    `${siteOrigin.replace(/\/$/, "")}/auth/callback`

  const sb = createClient(supabaseUrl, anonKey)
  const { data: signData, error: signErr } = await sb.auth.signUp({
    email,
    password,
    options: {
      data: { app_role: APP_ROLE_BUSINESS },
      emailRedirectTo,
    },
  })
  if (signErr) {
    return NextResponse.json({ error: signErr.message }, { status: 400 })
  }

  const userId = signData.user?.id
  if (!userId) {
    return NextResponse.json({ error: "No se obtuvo el id de usuario de Supabase." }, { status: 500 })
  }

  const apiBase =
    process.env.API_URL?.trim() || process.env.NEXT_PUBLIC_API_URL?.trim() || "http://localhost:8080"
  const internalRes = await fetch(`${apiBase.replace(/\/$/, "")}/api/internal/commerce-registration`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Internal-Secret": internalSecret,
    },
    body: JSON.stringify({
      supabase_user_id: userId,
      name,
      address,
      email: bizEmail,
      phone,
      payout_cbu: payoutCbu,
      payout_alias: payoutAlias || null,
      pool_id: poolId ?? null,
      ...(latitude !== undefined ? { latitude } : {}),
      ...(longitude !== undefined ? { longitude } : {}),
    }),
  })

  if (!internalRes.ok) {
    const t = await internalRes.text()
    return NextResponse.json(
      { error: t || `Error al registrar el comercio (${internalRes.status})` },
      { status: 502 }
    )
  }

  const session = signData.session
  return NextResponse.json({
    needsEmailConfirmation: !session,
    session: session
      ? {
          access_token: session.access_token,
          refresh_token: session.refresh_token,
          expires_at: session.expires_at,
          expires_in: session.expires_in,
          token_type: session.token_type,
        }
      : null,
    user: signData.user
      ? {
          id: signData.user.id,
          email: signData.user.email,
        }
      : null,
  })
}
