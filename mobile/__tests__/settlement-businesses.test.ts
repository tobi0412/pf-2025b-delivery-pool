import { mergeSettlementBusinesses } from '../src/utils/settlement-businesses';

describe('mergeSettlementBusinesses', () => {
  it('combina comercios de pedidos sin duplicar', () => {
    const result = mergeSettlementBusinesses(
      [
        { id: 1, name: 'Pizza Norte', address: 'Av A' },
        { id: 2, name: 'Café Sur', address: 'Av B' },
      ],
      []
    );
    expect(result).toHaveLength(2);
    expect(result.map((b) => b.id).sort()).toEqual([1, 2]);
  });

  it('agrega comercios solo presentes en pagos con nombre fallback', () => {
    const result = mergeSettlementBusinesses(
      [{ id: 1, name: 'Pizza Norte', address: 'Av A' }],
      [1, 5]
    );
    expect(result).toHaveLength(2);
    expect(result.find((b) => b.id === 5)?.name).toBe('Comercio #5');
  });

  it('ordena alfabéticamente por nombre', () => {
    const result = mergeSettlementBusinesses(
      [
        { id: 2, name: 'Zeta', address: '' },
        { id: 1, name: 'Alpha', address: '' },
      ],
      []
    );
    expect(result[0].name).toBe('Alpha');
    expect(result[1].name).toBe('Zeta');
  });
});
