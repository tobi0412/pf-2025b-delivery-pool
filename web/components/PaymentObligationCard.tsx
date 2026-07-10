"use client"

import { useId, type ComponentType, type ReactNode } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  isPaymentSettled,
  paymentStatusLabel,
  paymentStatusVariant,
} from "@/lib/payment-flow"
import { hasUploadedProof, type PaymentProofInfo } from "@/lib/payment-proof"
import { Check, Clipboard, Eye, FileImage, Landmark, X } from "lucide-react"

const money = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 })

type Props = {
  title: string
  subtitle: string
  amount: number
  status: string
  rejectionReason?: string | null
  busy?: boolean
  extraBadges?: ReactNode
  canDeclarePaid?: boolean
  canUploadProof?: boolean
  proof?: PaymentProofInfo | null
  adminCanApprove?: boolean
  adminCanReject?: boolean
  onDeclarePaid?: () => void
  onUploadProof?: (file: File) => void
  onViewProof?: () => void
  onApprove?: () => void
  onReject?: () => void
  onCopyAmount?: () => void
  onCopyCbu?: () => void
  onViewDetail?: () => void
  copyCbuDisabled?: boolean
}

function ActionButton({
  label,
  icon: Icon,
  onClick,
  disabled,
}: {
  label: string
  icon: ComponentType<{ className?: string }>
  onClick?: () => void
  disabled?: boolean
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      className="h-9 gap-2 text-xs"
      onClick={onClick}
      disabled={disabled}
    >
      <Icon className="h-3.5 w-3.5" />
      {label}
    </Button>
  )
}

export default function PaymentObligationCard({
  title,
  subtitle,
  amount,
  status,
  rejectionReason,
  busy,
  extraBadges,
  canDeclarePaid,
  canUploadProof,
  proof,
  adminCanApprove,
  adminCanReject,
  onDeclarePaid,
  onUploadProof,
  onViewProof,
  onApprove,
  onReject,
  onCopyAmount,
  onCopyCbu,
  onViewDetail,
  copyCbuDisabled,
}: Props) {
  const proofInputId = useId()
  const needsAction = status === "PENDING"
  const rejected = status === "REJECTED"
  const settled = isPaymentSettled(status)
  const showViewProof = hasUploadedProof(proof) && Boolean(onViewProof)
  const amountClass = rejected
    ? "text-destructive"
    : needsAction
      ? "text-amber-700"
      : settled
        ? "text-emerald-700"
        : "text-foreground"
  const subtitleClass = rejected
    ? "text-destructive"
    : needsAction
      ? "text-amber-800"
      : "text-muted-foreground"

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{title}</p>
          <p className={`mt-2 text-sm font-medium ${subtitleClass}`}>{subtitle}</p>
          <p className={`mt-1 text-3xl font-black tracking-tight ${amountClass}`}>{money.format(amount)}</p>
          {rejectionReason ? (
            <p className="mt-2 text-xs text-destructive">Motivo: {rejectionReason}</p>
          ) : null}
        </div>
        <div className="flex flex-col items-end gap-2">
          {extraBadges}
          <Badge variant={paymentStatusVariant(status)}>{paymentStatusLabel(status)}</Badge>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {onCopyAmount ? (
            <ActionButton label="Copiar importe" icon={Clipboard} onClick={onCopyAmount} disabled={busy} />
          ) : null}
          {onCopyCbu ? (
            <ActionButton
              label="Copiar CBU"
              icon={Landmark}
              onClick={onCopyCbu}
              disabled={busy || copyCbuDisabled}
            />
          ) : null}
          {onViewDetail ? (
            <ActionButton label="Ver detalle" icon={Eye} onClick={onViewDetail} disabled={busy} />
          ) : null}
          {canUploadProof && onUploadProof ? (
            <label
              htmlFor={proofInputId}
              className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 text-xs font-medium shadow-sm hover:bg-muted"
            >
              <FileImage className="h-3.5 w-3.5" />
              Adjuntar evidencia
              <Input
                id={proofInputId}
                type="file"
                accept="image/*,application/pdf"
                className="hidden"
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) onUploadProof(file)
                  e.target.value = ""
                }}
              />
            </label>
          ) : null}
          {showViewProof ? (
            <ActionButton label="Ver comprobante" icon={Eye} onClick={onViewProof} disabled={busy} />
          ) : null}
          {adminCanApprove && onApprove ? (
            <Button type="button" size="sm" className="h-9 text-xs" disabled={busy} onClick={onApprove}>
              <Check className="mr-1 h-3.5 w-3.5" />
              Confirmar recibido
            </Button>
          ) : null}
          {adminCanReject && onReject ? (
            <Button type="button" size="sm" variant="outline" className="h-9 text-xs" disabled={busy} onClick={onReject}>
              <X className="mr-1 h-3.5 w-3.5" />
              Rechazar
            </Button>
          ) : null}
        </div>

        {canDeclarePaid && onDeclarePaid ? (
          <Button type="button" size="sm" className="ml-auto h-9 shrink-0 text-xs" disabled={busy} onClick={onDeclarePaid}>
            {busy ? "Enviando…" : "Ya pagué"}
          </Button>
        ) : null}
      </div>
    </Card>
  )
}
