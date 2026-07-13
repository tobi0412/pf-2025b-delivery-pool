const moneyCurrency = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const moneyAmount = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Monto en pesos con separadores es-AR (ej. $12.345,67). */
export function formatMoney(value: number): string {
  return moneyCurrency.format(value);
}

/** Monto sin símbolo, formato es-AR (ej. 12.345,67). */
export function formatMoneyAmount(value: number): string {
  return moneyAmount.format(value);
}

/** Interpreta texto ingresado con formato es-AR o simple (coma o punto decimal). */
export function parseMoneyInput(raw: string): number {
  const value = raw.trim().replace(/\$/g, '').replace(/\s/g, '');
  if (!value) return NaN;

  const hasComma = value.includes(',');
  const hasDot = value.includes('.');

  if (hasComma && hasDot) {
    return parseFloat(value.replace(/\./g, '').replace(',', '.'));
  }
  if (hasComma) {
    return parseFloat(value.replace(',', '.'));
  }
  return parseFloat(value);
}
