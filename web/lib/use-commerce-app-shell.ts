"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { getSupabaseBrowserClient, getSupabaseSession } from "@/lib/supabase/client"
import { apiFetch } from "@/lib/api-client"
import { isAdminAccount, isRiderAccount } from "@/lib/auth-roles"

const API_BASE =
  typeof window !== "undefined"
    ? (window as unknown as { __DELIVERY_API_BASE_URL?: string }).__DELIVERY_API_BASE_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      "http://localhost:8080"
    : "http://localhost:8080"

export type CommerceBusiness = {
  id: number
  name: string
  pool_id?: number | null
}

export function useCommerceAppShell() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [businesses, setBusinesses] = useState<CommerceBusiness[]>([])
  const [role, setRole] = useState<"admin" | "business">("business")
  const [selectedBusinessId, setSelectedBusinessId] = useState(0)

  const authFetch = useCallback(
    (path: string, init?: RequestInit) => apiFetch(path, init, { baseUrl: API_BASE }),
    [],
  )

  const handleSignOut = useCallback(async () => {
    const sb = getSupabaseBrowserClient()
    if (!sb) return
    await sb.auth.signOut()
    router.replace("/login")
  }, [router])

  useEffect(() => {
    const run = async () => {
      const sb = getSupabaseBrowserClient()
      if (!sb) {
        setLoading(false)
        return
      }
      const session = await getSupabaseSession(sb)
      if (!session) {
        router.replace("/login")
        return
      }
      if (isRiderAccount(session.user)) {
        router.replace("/")
        return
      }
      const admin = isAdminAccount(session.user)
      setRole(admin ? "admin" : "business")
      setUserEmail(session.user.email ?? null)

      if (!admin) {
        const res = await authFetch("/api/businesses")
        if (res.ok) {
          const list: CommerceBusiness[] = await res.json()
          const bizList = Array.isArray(list) ? list : []
          setBusinesses(bizList)
          if (bizList.length > 0) {
            setSelectedBusinessId((prev) =>
              prev && bizList.some((b) => b.id === prev) ? prev : bizList[0].id,
            )
          }
        }
      } else {
        setBusinesses([])
        setSelectedBusinessId(0)
      }
      setLoading(false)
    }
    void run()
  }, [authFetch, router])

  return {
    loading,
    userEmail,
    businesses,
    role,
    selectedBusinessId,
    setSelectedBusinessId,
    handleSignOut,
    authFetch,
  }
}
