"use client"

import type { ReactNode } from "react"
import { CommerceAppHeader } from "@/components/CommerceAppHeader"
import { cn } from "@/lib/utils"

type BusinessOption = {
  id: number
  name: string
}

type CommercePageFrameProps = {
  children: ReactNode
  email?: string | null
  businesses: BusinessOption[]
  selectedBusinessId?: number
  onBusinessChange?: (id: number) => void
  onSignOut: () => void | Promise<void>
  role?: "admin" | "business"
  maxWidth?: "2xl" | "4xl" | "6xl" | "7xl"
  className?: string
}

const maxWidthClass: Record<NonNullable<CommercePageFrameProps["maxWidth"]>, string> = {
  "2xl": "max-w-2xl",
  "4xl": "max-w-4xl",
  "6xl": "max-w-6xl",
  "7xl": "max-w-7xl",
}

export function CommercePageFrame({
  children,
  email,
  businesses,
  selectedBusinessId = 0,
  onBusinessChange,
  onSignOut,
  role = "business",
  maxWidth = "6xl",
  className,
}: CommercePageFrameProps) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-muted/30 to-background">
      <CommerceAppHeader
        email={email}
        businesses={businesses}
        selectedBusinessId={selectedBusinessId}
        onBusinessChange={onBusinessChange}
        onSignOut={onSignOut}
        role={role}
      />
      <main
        className={cn(
          "mx-auto space-y-8 px-4 py-8 pb-20 md:px-8",
          maxWidthClass[maxWidth],
          className,
        )}
      >
        {children}
      </main>
    </div>
  )
}
