"use client"

import { Button } from "@/components/ui/button"
import { buildWhatsAppUrl } from "@/lib/whatsapp"
import { cn } from "@/lib/utils"
import { MessageCircle } from "lucide-react"

type Props = {
  phone: string | null | undefined
  label?: string
  message?: string
  size?: "sm" | "default"
  variant?: "outline" | "ghost" | "secondary"
  className?: string
}

export default function WhatsAppContactButton({
  phone,
  label = "WhatsApp",
  message,
  size = "sm",
  variant = "outline",
  className,
}: Props) {
  const url = buildWhatsAppUrl(phone, message)
  if (!url) return null

  return (
    <Button
      type="button"
      size={size}
      variant={variant}
      className={cn(
        "h-8 shrink-0 gap-1.5 rounded-full border-[#1fb858]/30 bg-[#25D366] px-3 text-xs font-bold text-white shadow-sm shadow-[#25D366]/20 transition-all dark:border-[#1fb858]/35 dark:bg-[#25D366] dark:text-white",
        "hover:border-[#1fb858]/40 hover:bg-[#1fb858] hover:text-white hover:shadow-md hover:shadow-[#25D366]/25 dark:hover:bg-[#1fb858] dark:hover:text-white",
        "focus-visible:ring-[#25D366]/35 active:scale-[0.98]",
        size === "default" && "h-9 px-4 text-sm",
        className,
      )}
      title="Contactar por WhatsApp (fuera de DeliveryPool)"
      onClick={() => window.open(url, "_blank", "noopener,noreferrer")}
    >
      <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white/20">
        <MessageCircle className="h-3.5 w-3.5" />
      </span>
      <span className="truncate">{label}</span>
    </Button>
  )
}
