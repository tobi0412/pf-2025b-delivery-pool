"use client"

import { resolveClientApiBaseUrl } from "@/lib/api-base-url"
import { getSupabaseBrowserClient, getSupabaseSession, refreshSupabaseSession } from "@/lib/supabase/client"

type ApiFetchOptions = {
  baseUrl?: string
}

export async function apiFetch(path: string, init: RequestInit = {}, options: ApiFetchOptions = {}) {
  const sb = getSupabaseBrowserClient()
  const session = sb ? await getSupabaseSession(sb) : null
  const token = session?.access_token

  if (!token) {
    throw new Error("Sesion no autenticada. Inicia sesion para continuar.")
  }

  const baseUrl = resolveClientApiBaseUrl(options.baseUrl)

  const headers = new Headers(init.headers || {})
  headers.set("Authorization", `Bearer ${token}`)

  const doFetch = (authToken: string) => {
    const requestHeaders = new Headers(headers)
    requestHeaders.set("Authorization", `Bearer ${authToken}`)
    return fetch(`${baseUrl}${path}`, {
      ...init,
      headers: requestHeaders,
    })
  }

  let response = await doFetch(token)

  // Token posiblemente vencido/rotado: intentar refresh una sola vez y reintentar.
  if (response.status === 401 && sb) {
    const refreshedToken = (await refreshSupabaseSession(sb))?.access_token
    if (refreshedToken && refreshedToken !== token) {
      response = await doFetch(refreshedToken)
    }
  }

  return response
}
