"use client"

import { resolveClientApiBaseUrl } from "@/lib/api-base-url"
import { getSupabaseBrowserClient, getSupabaseSession, refreshSupabaseSession } from "@/lib/supabase/client"

type ApiFetchOptions = {
  baseUrl?: string
}

type SharedGetSnapshot = {
  status: number
  statusText: string
  headers: Headers
  body: ArrayBuffer
}

/** Evita ráfagas duplicadas (Strict Mode / MapView + panel) contra la misma URL. */
const inflightGets = new Map<string, Promise<SharedGetSnapshot>>()

function isDedupeableGet(init: RequestInit): boolean {
  const method = (init.method ?? "GET").toUpperCase()
  return method === "GET" && init.body == null
}

function snapshotToResponse(snapshot: SharedGetSnapshot): Response {
  return new Response(snapshot.body.slice(0), {
    status: snapshot.status,
    statusText: snapshot.statusText,
    headers: snapshot.headers,
  })
}

export async function apiFetch(path: string, init: RequestInit = {}, options: ApiFetchOptions = {}) {
  const baseUrl = resolveClientApiBaseUrl(options.baseUrl)
  const dedupeKey = isDedupeableGet(init) ? `${baseUrl}|${path}` : null

  if (dedupeKey) {
    const existing = inflightGets.get(dedupeKey)
    if (existing) {
      return snapshotToResponse(await existing)
    }

    const snapshotPromise = (async () => {
      const response = await performApiFetch(path, init, baseUrl)
      const body = await response.arrayBuffer()
      return {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
        body,
      } satisfies SharedGetSnapshot
    })()

    // Registrar antes del primer await del caller para que Strict Mode/MapView compartan.
    inflightGets.set(dedupeKey, snapshotPromise)
    try {
      return snapshotToResponse(await snapshotPromise)
    } finally {
      inflightGets.delete(dedupeKey)
    }
  }

  const response = await performApiFetch(path, init, baseUrl)
  const body = await response.arrayBuffer()
  return snapshotToResponse({
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
    body,
  })
}

async function performApiFetch(path: string, init: RequestInit, baseUrl: string) {
  const sb = getSupabaseBrowserClient()
  const session = sb ? await getSupabaseSession(sb) : null
  const token = session?.access_token

  if (!token) {
    throw new Error("Sesion no autenticada. Inicia sesion para continuar.")
  }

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
