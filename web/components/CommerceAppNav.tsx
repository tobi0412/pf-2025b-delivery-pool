"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { BarChart3, ClipboardList, History, LayoutDashboard, UserCircle, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const COMMERCE_NAV_ITEMS = [
  { href: "/", label: "Operaciones", icon: LayoutDashboard, exact: true },
  { href: "/orders/history", label: "Historial", icon: History },
  { href: "/metricas", label: "Métricas", icon: BarChart3 },
  { href: "/pools", label: "Pools", icon: Users },
  { href: "/liquidaciones", label: "Liquidaciones", icon: ClipboardList },
  { href: "/profile", label: "Perfil", icon: UserCircle },
] as const

const ADMIN_NAV_ITEMS = [
  { href: "/metricas", label: "Métricas", icon: BarChart3 },
  { href: "/pools", label: "Pools", icon: Users },
  { href: "/liquidaciones", label: "Liquidaciones", icon: ClipboardList },
  { href: "/profile", label: "Perfil", icon: UserCircle },
] as const

export function commerceNavItemClassName(active: boolean) {
  return cn(
    "gap-1.5 sm:gap-2",
    active
      ? "bg-muted text-foreground font-medium border border-border shadow-sm"
      : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
  )
}

function isNavActive(pathname: string, href: string, exact?: boolean) {
  if (exact) return pathname === href
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function CommerceAppNav({ role = "business" }: { role?: "admin" | "business" }) {
  const pathname = usePathname()
  const items = role === "admin" ? ADMIN_NAV_ITEMS : COMMERCE_NAV_ITEMS

  return (
    <div className="flex items-center gap-0.5 sm:gap-1">
      {items.map((item) => {
        const { href, label, icon: Icon } = item
        const active = isNavActive(pathname, href, "exact" in item ? item.exact : undefined)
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
