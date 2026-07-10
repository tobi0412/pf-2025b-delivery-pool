import { redirect } from "next/navigation"
import { resolveAuthRedirect } from "@/lib/auth-redirects"
import { getServerSession } from "@/lib/supabase/server-session"
import DeliveryPoolPanelClient from "./DeliveryPoolPanelClient"

export default async function HomePage() {
  const session = await getServerSession()
  const redirectTo = resolveAuthRedirect(session, "home")
  if (redirectTo) redirect(redirectTo)
  if (!session?.user) redirect("/login")
  return <DeliveryPoolPanelClient initialUser={session.user} />
}
