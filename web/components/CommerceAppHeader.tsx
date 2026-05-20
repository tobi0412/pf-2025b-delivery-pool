"use client"

import Link from "next/link"
import { Truck } from "lucide-react"
import { CommerceAppNav } from "@/components/CommerceAppNav"
import { UserAccountMenu } from "@/components/UserAccountMenu"

type BusinessOption = {
  id: number
  name: string
}

type CommerceAppHeaderProps = {
  email?: string | null
  businesses: BusinessOption[]
  selectedBusinessId?: number
  onBusinessChange?: (id: number) => void
  onSignOut: () => void | Promise<void>
}

export function CommerceAppHeader({
  email,
  businesses,
  selectedBusinessId = 0,
  onBusinessChange,
  onSignOut,
}: CommerceAppHeaderProps) {
  const commerceName =
    businesses.length === 1
      ? businesses[0].name
      : businesses.find((b) => b.id === selectedBusinessId)?.name

  return (
    <header className="sticky top-0 z-1100 border-b border-border/60 bg-background/85 backdrop-blur-md supports-[backdrop-filter]:bg-background/70 shadow-sm shadow-black/5">
      <div className="mx-auto max-w-7xl px-4 md:px-8">
        <div className="flex min-h-14 items-center justify-between gap-4 py-2">
          <Link
            href="/"
            className="flex min-w-0 flex-1 items-center gap-3 rounded-lg outline-none ring-offset-background transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary shadow-md">
              <Truck className="h-5 w-5 text-primary-foreground" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-base font-semibold tracking-tight text-foreground sm:text-lg">
                DeliveryPool
              </p>
              {businesses.length === 1 ? (
                <p className="truncate text-xs font-medium text-muted-foreground sm:text-sm">
                  {businesses[0].name}
                </p>
              ) : businesses.length > 1 ? (
                <>
                  <p className="truncate text-[11px] text-muted-foreground">
                    Varios comercios en esta cuenta (solo pruebas)
                  </p>
                  <select
                    id="business-selector"
                    value={selectedBusinessId || ""}
                    onChange={(e) => onBusinessChange?.(Number(e.target.value))}
                    aria-label="Comercio"
                    className="mt-1 h-8 max-w-full rounded-md border border-input bg-background px-2 text-xs font-medium text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:max-w-xs"
                  >
                    <option value="">Elegí comercio…</option>
                    {businesses.map((business) => (
                      <option key={business.id} value={business.id}>
                        {business.name}
                      </option>
                    ))}
                  </select>
                </>
              ) : null}
            </div>
          </Link>

          <nav className="flex shrink-0 items-center gap-1 sm:gap-2">
            <CommerceAppNav />
            <UserAccountMenu
              email={email}
              commerceName={commerceName}
              onSignOut={onSignOut}
            />
          </nav>
        </div>
      </div>
    </header>
  )
}
