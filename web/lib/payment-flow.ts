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

export function paymentStatusVariant(status: string): "default" | "secondary" | "destructive" {
  if (status === "PAID" || status === "APPROVED") return "default"
  if (status === "REJECTED") return "destructive"
  return "secondary"
}

export function isPaymentActionRequired(status: string) {
  return status === "PENDING" || status === "REJECTED"
}

export function isPaymentAwaitingReview(status: string) {
  return status === "PROOF_SUBMITTED"
}

export function cycleDayKey(periodStart: string) {
  return new Date(periodStart).toISOString().slice(0, 10)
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
