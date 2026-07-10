import { redirect } from "next/navigation"
import { resolveAuthRedirect } from "@/lib/auth-redirects"
import { getServerSession } from "@/lib/supabase/server-session"
import RegisterAdminClient from "./RegisterAdminClient"

export default async function RegisterAdminPage() {
  const session = await getServerSession()
  const redirectTo = resolveAuthRedirect(session, "login")
  if (redirectTo) redirect(redirectTo)
  return <RegisterAdminClient />
}
