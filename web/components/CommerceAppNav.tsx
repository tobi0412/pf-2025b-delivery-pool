"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { History, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const NAV_ITEMS = [
  { href: "/orders/history", label: "Historial", icon: History },
  { href: "/pools", label: "Pools", icon: Users },
] as const

export function commerceNavItemClassName(active: boolean) {
  return cn(
    "gap-1.5 sm:gap-2",
    active
      ? "bg-muted text-foreground font-medium border border-border shadow-sm"
      : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
  )
}

export function CommerceAppNav() {
  const pathname = usePathname()

  return (
    <div className="flex items-center gap-0.5 sm:gap-1">
      {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`)
        return (
          <Button
            key={href}
            variant="ghost"
            size="sm"
            className={commerceNavItemClassName(active)}
            asChild
          >
            <Link href={href}>
              <Icon className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">{label}</span>
            </Link>
          </Button>
        )
      })}
    </div>
  )
}
