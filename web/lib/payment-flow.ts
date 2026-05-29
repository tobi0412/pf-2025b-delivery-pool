export function paymentStatusLabel(status: string) {
  const labels: Record<string, string> = {
    OPEN: "En curso",
    CLOSED: "Cerrada",
    PENDING: "Pendiente",
    PROOF_SUBMITTED: "En revisión",
    APPROVED: "Aprobado",
    REJECTED: "Rechazado",
    PAID: "Pagado",
    AWAITING_INBOUND: "Esperando comercios",
    AWAITING_OUTBOUND: "Pagos al comercio",
    CLOSED_WITH_EXCEPTIONS: "Cerrada con excepciones",
  }
  return labels[status] ?? status
}

export function paymentStatusVariant(status: string): "default" | "secondary" | "destructive" | "outline" | "neutral" {
  if (status === "REJECTED") return "destructive"
  if (status === "PENDING") return "outline"
  if (status === "PAID" || status === "APPROVED") return "default"
  return "neutral"
}

export function isPaymentActionRequired(status: string) {
  return status === "PENDING" || status === "REJECTED"
}

export function isPaymentAwaitingReview(status: string) {
  return status === "PROOF_SUBMITTED"
}

export function isPaymentSettled(status: string) {
  return status === "PAID" || status === "APPROVED"
}

/** Clave yyyy-mm-dd en hora local (evita desfase UTC en el calendario). */
export function cycleDayKey(periodStart: string) {
  const d = new Date(periodStart)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

export function cycleDayLabel(periodStart: string, status: string) {
  const day = new Date(periodStart).toLocaleDateString("es-AR", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
  return `${day} · ${paymentStatusLabel(status)}`
}

export function payerSubtitle(status: string) {
  if (status === "REJECTED") return "Revisá el pago y volvé a declararlo"
  if (status === "PROOF_SUBMITTED") return "Pago declarado — esperando confirmación del admin"
  if (isPaymentSettled(status)) return "Pago confirmado"
  return "Transferí al administrador"
}

export function adminInboundSubtitle(status: string) {
  if (status === "REJECTED") return "Rechazaste el pago — el comercio puede reintentar"
  if (status === "PROOF_SUBMITTED") return "El comercio declaró que pagó — confirmá si lo recibiste"
  if (isPaymentSettled(status)) return "Cobrado por el servicio del periodo"
  return "Te deben transferir por el servicio del periodo"
}

export function adminDailyInboundSubtitle(status: string) {
  if (status === "REJECTED") return "Rechazaste el pago del comercio"
  if (status === "PROOF_SUBMITTED") return "El comercio declaró que transfirió — confirmá recepción"
  if (isPaymentSettled(status)) return "Transferencia recibida"
  return "Te deben transferir efectivo del día"
}
