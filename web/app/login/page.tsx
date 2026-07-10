import { redirect } from "next/navigation"
import { resolveAuthRedirect } from "@/lib/auth-redirects"
import { getServerSession } from "@/lib/supabase/server-session"
import LoginClient from "./LoginClient"

export default async function LoginPage() {
  const session = await getServerSession()
  const redirectTo = resolveAuthRedirect(session, "login")
  if (redirectTo) redirect(redirectTo)
  return <LoginClient />
}
