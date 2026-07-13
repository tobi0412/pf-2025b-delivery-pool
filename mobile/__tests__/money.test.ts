import { formatMoney, formatMoneyAmount, parseMoneyInput } from '../src/utils/money';

describe('money utils', () => {
  it('formatMoney usa separadores es-AR', () => {
    expect(formatMoney(12345.67)).toMatch(/12\.345,67/);
    expect(formatMoney(500)).toMatch(/500,00/);
  });

  it('formatMoneyAmount omite símbolo de moneda', () => {
    expect(formatMoneyAmount(1234.5)).toBe('1.234,50');
  });

  it('parseMoneyInput interpreta formato es-AR', () => {
    expect(parseMoneyInput('1.234,56')).toBe(1234.56);
    expect(parseMoneyInput('500,50')).toBe(500.5);
    expect(parseMoneyInput('500')).toBe(500);
    expect(parseMoneyInput('$ 1.234,56')).toBe(1234.56);
  });
});
