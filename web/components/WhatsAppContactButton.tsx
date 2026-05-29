"use client"

import { Button } from "@/components/ui/button"
import { buildWhatsAppUrl } from "@/lib/whatsapp"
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
      className={className ?? "h-8 gap-1.5 text-xs"}
      title="Contactar por WhatsApp (fuera de DeliveryPool)"
      onClick={() => window.open(url, "_blank", "noopener,noreferrer")}
    >
      <MessageCircle className="h-3.5 w-3.5" />
      {label}
    </Button>
  )
}
