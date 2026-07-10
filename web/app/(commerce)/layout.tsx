import type { ReactNode } from "react"
import { redirect } from "next/navigation"
import { resolveAuthRedirect } from "@/lib/auth-redirects"
import { getServerSession } from "@/lib/supabase/server-session"

export default async function CommerceLayout({ children }: { children: ReactNode }) {
  const session = await getServerSession()
  const redirectTo = resolveAuthRedirect(session, "commerce")
  if (redirectTo) redirect(redirectTo)
  return children
}
