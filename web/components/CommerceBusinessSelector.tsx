"use client"

import { Check, ChevronDown, Store } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { commerceNavItemClassName } from "@/components/CommerceAppNav"
import { cn } from "@/lib/utils"

type BusinessOption = {
  id: number
  name: string
}

type CommerceBusinessSelectorProps = {
  businesses: BusinessOption[]
  selectedBusinessId?: number
  onBusinessChange?: (id: number) => void
  className?: string
}

export function CommerceBusinessSelector({
  businesses,
  selectedBusinessId = 0,
  onBusinessChange,
  className,
}: CommerceBusinessSelectorProps) {
  if (businesses.length === 0) return null

  const selected =
    businesses.find((b) => b.id === selectedBusinessId) ?? businesses[0]
  const label = selected?.name ?? "Comercio"

  if (businesses.length === 1) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        tabIndex={-1}
        aria-label={`Comercio: ${label}`}
        className={cn(
          commerceNavItemClassName(true),
          "max-w-[7.5rem] cursor-default sm:max-w-[10rem]",
          className,
        )}
      >
        <Store className="h-4 w-4 shrink-0" />
        <span className="truncate">{label}</span>
      </Button>
    )
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label="Elegir comercio"
          className={cn(
            commerceNavItemClassName(true),
            "max-w-[7.5rem] sm:max-w-[10rem]",
            className,
          )}
        >
          <Store className="h-4 w-4 shrink-0" />
          <span className="truncate">{label}</span>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-60" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {businesses.map((business) => {
          const active = business.id === selectedBusinessId
          return (
            <DropdownMenuItem
              key={business.id}
              className="cursor-pointer gap-2"
              onClick={() => onBusinessChange?.(business.id)}
            >
              <span className="flex-1 truncate">{business.name}</span>
              {active ? <Check className="h-4 w-4 shrink-0 opacity-70" /> : null}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
