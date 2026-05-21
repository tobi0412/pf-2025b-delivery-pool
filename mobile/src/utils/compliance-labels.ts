const COMPLIANCE_LABELS: Record<string, string> = {
  SHIFT_NO_SHOW: 'No te presentaste al turno',
  SHIFT_LATE_CANCEL: 'Cancelación tardía de turno',
  ORDER_ABANDONED: 'Abandonaste un pedido en curso',
};

/** Texto legible para un código de aviso de cumplimiento. */
export function complianceEventLabel(code: string): string {
  return COMPLIANCE_LABELS[code] ?? code.replaceAll('_', ' ').toLowerCase();
}
