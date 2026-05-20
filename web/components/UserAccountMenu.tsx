"use client"

import Link from "next/link"
import { LogOut, ChevronDown, UserCircle, History } from "lucide-react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { commerceNavItemClassName } from "@/components/CommerceAppNav"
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

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label="Menú de cuenta"
          className={commerceNavItemClassName(false)}
        >
          <Avatar className="h-6 w-6 border border-border/60">
            <AvatarFallback className="text-[10px] font-semibold">{initials}</AvatarFallback>
          </Avatar>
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
