"use client"

import Link from "next/link"
import { LogOut, ChevronDown, UserCircle, History } from "lucide-react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

function initialsFromCommerce(name: string | undefined | null, email: string | undefined | null): string {
  if (name?.trim()) {
    const parts = name.trim().split(/\s+/).filter(Boolean)
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase().slice(0, 2)
    }
    return name.trim().slice(0, 2).toUpperCase()
  }
  if (!email) return "?"
  const local = email.split("@")[0] ?? email
  const cleaned = local.replace(/[^a-zA-Z0-9]/g, " ").trim()
  const parts = cleaned.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase().slice(0, 2)
  }
  return local.slice(0, 2).toUpperCase()
}

function triggerLabel(commerceName: string | undefined | null, email: string | undefined | null): string {
  if (commerceName?.trim()) return commerceName.trim()
  const local = email?.split("@")[0]?.trim()
  if (local) return local
  return email ?? "Cuenta"
}

export function UserAccountMenu({
  email,
  commerceName,
  onSignOut,
  showHistoryLink = true,
}: {
  email: string | undefined | null
  commerceName?: string | null
  onSignOut: () => void | Promise<void>
  showHistoryLink?: boolean
}) {
  const initials = initialsFromCommerce(commerceName ?? undefined, email ?? undefined)
  const label = triggerLabel(commerceName ?? undefined, email ?? undefined)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9 gap-2 rounded-full border-border/80 bg-background pl-1 pr-2 shadow-sm hover:bg-muted/60"
        >
          <Avatar className="h-7 w-7 border border-border/60">
            <AvatarFallback className="text-[11px] font-semibold">{initials}</AvatarFallback>
          </Avatar>
          <span className="hidden max-w-[140px] truncate text-sm font-medium sm:inline">{label}</span>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-60" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem className="gap-2 cursor-pointer" asChild>
          <Link href="/profile">
            <UserCircle className="h-4 w-4" />
            Mi perfil
          </Link>
        </DropdownMenuItem>
        {showHistoryLink ? (
          <DropdownMenuItem className="gap-2 cursor-pointer" asChild>
            <Link href="/orders/history">
              <History className="h-4 w-4" />
              Historial de pedidos
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="gap-2 cursor-pointer"
          onClick={() => void onSignOut()}
        >
          <LogOut className="h-4 w-4" />
          Cerrar sesión
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
