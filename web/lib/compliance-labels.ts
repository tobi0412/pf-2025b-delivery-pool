const COMPLIANCE_LABELS: Record<string, string> = {
  SHIFT_NO_SHOW: "No se presentó al turno",
  SHIFT_LATE_CANCEL: "Cancelación tardía de turno",
  ORDER_ABANDONED: "Abandonó un pedido en curso",
  CASH_SETTLEMENT_REJECTED: "Rendición de efectivo rechazada",
  CASH_SETTLEMENT_OVERDUE: "Rendición de efectivo vencida",
  CASH_SETTLEMENT_GRACE_EXPIRED: "Plazo de gracia para rendir vencido",
}

export function complianceEventLabel(code: string): string {
  return COMPLIANCE_LABELS[code] ?? code.replaceAll("_", " ").toLowerCase()
}

export function complianceEventSeverity(code: string): "warning" | "destructive" | "muted" {
  if (code.startsWith("CASH_")) return "destructive"
  if (code === "ORDER_ABANDONED" || code === "SHIFT_NO_SHOW") return "warning"
  return "muted"
}
