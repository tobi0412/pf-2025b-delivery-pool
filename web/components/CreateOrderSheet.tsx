"use client"

import { Plus } from "lucide-react"
import { CreateOrderForm } from "@/components/CreateOrderForm"
import { commercePanelHeaderClass, CommercePanelTitle } from "@/components/commerce/commerce-ui"
import { cn } from "@/lib/utils"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"

type CreateOrderSheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  selectedBusinessId: number
  apiBaseUrl: string
  geoapifyApiKey: string
  onError: (message: string | null) => void
  onSuccess: () => void
}

export function CreateOrderSheet({
  open,
  onOpenChange,
  selectedBusinessId,
  apiBaseUrl,
  geoapifyApiKey,
  onError,
  onSuccess,
}: CreateOrderSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex h-dvh max-h-dvh w-full flex-col gap-0 overflow-hidden border-l border-border/70 bg-background p-0 sm:max-w-md"
      >
        <SheetHeader
          className={cn(commercePanelHeaderClass, "shrink-0 space-y-0 pr-12 text-left")}
        >
          <CommercePanelTitle icon={Plus} title="Nuevo pedido" subtitle="Completá los datos del envío." />
          <SheetTitle className="sr-only">Nuevo pedido</SheetTitle>
          <SheetDescription className="sr-only">Completá los datos del envío.</SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
          {selectedBusinessId <= 0 ? (
            <p className="rounded-xl border border-dashed border-border/80 bg-muted/10 p-6 text-center text-sm text-muted-foreground">
              Elegí un comercio antes de crear un pedido.
            </p>
          ) : (
            <CreateOrderForm
              embedded
              selectedBusinessId={selectedBusinessId}
              onError={onError}
              apiBaseUrl={apiBaseUrl}
              geoapifyApiKey={geoapifyApiKey}
              onSuccess={() => {
                onSuccess()
                onOpenChange(false)
              }}
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
