import { redirect } from "next/navigation"
import { resolveAuthRedirect } from "@/lib/auth-redirects"
import { getServerSession } from "@/lib/supabase/server-session"
import LiquidacionesClient from "./LiquidacionesClient"

export default async function LiquidacionesPage() {
  const session = await getServerSession()
  const redirectTo = resolveAuthRedirect(session, "liquidaciones")
  if (redirectTo) redirect(redirectTo)
  if (!session?.user) redirect("/login")
  return <LiquidacionesClient initialUser={session.user} />
}
