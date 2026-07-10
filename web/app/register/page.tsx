import { redirect } from "next/navigation"
import { resolveAuthRedirect } from "@/lib/auth-redirects"
import { getServerSession } from "@/lib/supabase/server-session"
import RegisterCommerceClient from "./RegisterCommerceClient"

export default async function RegisterCommercePage() {
  const session = await getServerSession()
  const redirectTo = resolveAuthRedirect(session, "login")
  if (redirectTo) redirect(redirectTo)
  return <RegisterCommerceClient />
}
