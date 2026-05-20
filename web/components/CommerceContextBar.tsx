"use client"

import { MapPin, Plus, Store } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { ActiveOrderBusiness } from "@/lib/active-order"

type CommerceContextBarProps = {
  businesses: ActiveOrderBusiness[]
  selectedBusinessId: number
  onBusinessChange: (id: number) => void
  onCreateOrder: () => void
}

export function CommerceContextBar({
  businesses,
  selectedBusinessId,
  onBusinessChange,
  onCreateOrder,
}: CommerceContextBarProps) {
  const selected =
    businesses.find((b) => b.id === selectedBusinessId) ?? businesses[0] ?? null

  return (
    <div className="shrink-0 border-b border-border/50 bg-background/60 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-8">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 sm:gap-3">
          {selected ? (
            <>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Store className="h-4 w-4" />
              </div>

              <div className="min-w-0">
                {businesses.length > 1 ? (
                  <Select
                    value={String(selectedBusinessId)}
                    onValueChange={(v) => onBusinessChange(Number(v))}
                  >
                    <SelectTrigger className="h-8 w-auto max-w-[200px] border-0 bg-transparent p-0 text-sm font-semibold shadow-none focus:ring-0 sm:max-w-[240px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {businesses.map((b) => (
                        <SelectItem key={b.id} value={String(b.id)}>
                          {b.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <p className="truncate text-sm font-semibold text-foreground">{selected.name}</p>
                )}
                <p className="flex max-w-md items-center gap-1 truncate text-xs text-muted-foreground">
                  <MapPin className="h-3 w-3 shrink-0" />
                  {selected.address}
                </p>
              </div>
            </>
          ) : null}
        </div>

        <Button
          type="button"
          size="sm"
          className="gap-2 font-bold shadow-lg hover:shadow-xl"
          onClick={onCreateOrder}
        >
          <Plus className="h-4 w-4" />
          <span className="hidden sm:inline">Nuevo pedido</span>
          <span className="sm:hidden">Nuevo</span>
        </Button>
      </div>
    </div>
  )
}
