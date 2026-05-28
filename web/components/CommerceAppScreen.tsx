"use client"

import type { ReactNode } from "react"
import { CommerceAppHeader } from "@/components/CommerceAppHeader"
import { useCommerceAppShell } from "@/lib/use-commerce-app-shell"
import { cn } from "@/lib/utils"

type CommerceAppScreenProps = {
  children: ReactNode
  mainClassName?: string
  loadingMessage?: string
}

export function CommerceAppScreen({
  children,
  mainClassName,
  loadingMessage = "Cargando…",
}: CommerceAppScreenProps) {
  const {
    loading,
    userEmail,
    businesses,
    selectedBusinessId,
    setSelectedBusinessId,
    handleSignOut,
  } = useCommerceAppShell()

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background via-muted to-background">
        <p className="text-sm text-muted-foreground">{loadingMessage}</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-muted to-background">
      <CommerceAppHeader
        email={userEmail}
        businesses={businesses}
        selectedBusinessId={selectedBusinessId}
        onBusinessChange={setSelectedBusinessId}
        onSignOut={handleSignOut}
      />
      <main className={cn(mainClassName)}>{children}</main>
    </div>
  )
}

export { useCommerceAppShell } from "@/lib/use-commerce-app-shell"
