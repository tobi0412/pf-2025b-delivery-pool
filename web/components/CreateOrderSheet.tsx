"use client"

import { CreateOrderForm } from "@/components/CreateOrderForm"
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
        className="flex h-dvh max-h-dvh w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-md"
      >
        <SheetHeader className="shrink-0 space-y-1 border-b border-border/60 px-5 py-4 pr-12 text-left">
          <SheetTitle className="text-lg font-bold">Nuevo pedido</SheetTitle>
          <SheetDescription className="text-xs">
            Completá los datos del envío.
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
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
