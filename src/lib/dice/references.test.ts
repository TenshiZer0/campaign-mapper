import { describe, it, expect } from 'vitest';
import { rollFormula, parseDice, possibleRange, validateCustomRoll, formatRollBreakdown, rollExpression, RollError } from './index';

/** Random source that returns the given values in order */
function fixed(values: number[]) {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)];
}
const r = (face: number, sides: number) => (face - 0.5) / sides;

const ROLLS = [
  { id: '1', name: 'Encontro na estrada', formula: '2d6', ranges: [], createdAt: '', updatedAt: '' },
  { id: '2', name: 'Tesouro', formula: '1d6*10+1d6', ranges: [], createdAt: '', updatedAt: '' },
];
const resolve = (name: string) => ROLLS.find(r => r.name.toLowerCase() === name.trim().toLowerCase())?.formula;

describe('parseDice with saved-roll references', () => {
  it('reads {Name} as a reference, names may have spaces and accents', () => {
    const res = parseDice('{Encontro na estrada}+1d6');
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.expression.root).toMatchObject({ kind: 'binary', left: { kind: 'ref', name: 'Encontro na estrada' } });
  });

  it('rejects unclosed or empty braces', () => {
    expect(parseDice('{Encontro+1d6').ok).toBe(false);
    expect(parseDice('{}+1d6').ok).toBe(false);
  });
});

describe('rolling with references', () => {
  it('uses the total of the saved roll', () => {
    // 2d6 -> 3 and 4 = 7; plus 1d6 -> 5 = 12
    const res = rollFormula('{Encontro na estrada}+1d6', fixed([r(3, 6), r(4, 6), r(5, 6)]), resolve);
    expect(res.ok && res.result.total).toBe(12);
    expect(res.ok && formatRollBreakdown(res.result)).toBe('(3+4)+5 = 12');
  });

  it('works with multiplication and nested saved rolls', () => {
    // {Tesouro} = 1*10+1 = 11 (dice 1 and 1); times 2 = 22
    const res = rollFormula('{Tesouro}*2', fixed([r(1, 6), r(1, 6)]), resolve);
    expect(res.ok && res.result.total).toBe(22);
  });

  it('reports a missing roll', () => {
    const res = rollFormula('{Não existe}+1d6', undefined, resolve);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain('não existe neste mapa');
  });

  it('reports a cycle instead of looping', () => {
    const loop = (name: string) => (name === 'A' ? '{B}' : name === 'B' ? '{A}' : undefined);
    const res = rollFormula('{A}', undefined, loop);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain('usa a si mesmo');
  });

  it('counts the dice of saved rolls in the limit', () => {
    const many = (name: string) => (name === 'Muitos' ? '100d6' : undefined);
    const res = rollFormula('{Muitos}+1d6', undefined, many);
    expect(res.ok).toBe(false);
  });

  it('throws RollError from rollExpression directly', () => {
    const parsed = parseDice('{X}');
    if (!parsed.ok) throw new Error('parse');
    expect(() => rollExpression(parsed.expression, undefined, () => undefined)).toThrow(RollError);
  });
});

describe('possible range with references', () => {
  it('uses the range of the saved roll', () => {
    const parsed = parseDice('{Encontro na estrada}+1d6');
    if (!parsed.ok) throw new Error('parse');
    expect(possibleRange(parsed.expression, resolve)).toEqual({ min: 3, max: 18 });
  });
});

describe('validateCustomRoll with saved rolls', () => {
  const others = ROLLS.map(r => ({ id: r.id, name: r.name, formula: r.formula }));

  it('accepts a reference to a saved roll', () => {
    const check = validateCustomRoll('Combate', '{Tesouro}+1d6', [], others);
    expect(check.errors).toEqual([]);
    expect(check.possible).toEqual({ min: 12, max: 72 });
  });

  it('rejects a missing reference', () => {
    const check = validateCustomRoll('Combate', '{Nada}+1d6', [], others);
    expect(check.errors.some(e => e.includes('não existe'))).toBe(true);
  });

  it('rejects a duplicate name, ignoring case', () => {
    const check = validateCustomRoll('tesouro', '1d6', [], others);
    expect(check.errors.some(e => e.includes('Já existe'))).toBe(true);
  });

  it('allows keeping the same name when editing that roll', () => {
    const check = validateCustomRoll('Tesouro', '1d6', [], others, '2');
    expect(check.errors).toEqual([]);
  });

  it('rejects a cycle through another roll', () => {
    const cyclic = [
      { id: '1', name: 'A', formula: '1d6' },
      { id: '2', name: 'B', formula: '{C}' },
    ];
    // Editing A to use B, while B uses C, and C uses A
    const chain = [...cyclic, { id: '3', name: 'C', formula: '{A}' }];
    const check = validateCustomRoll('A', '{B}', [], chain, '1');
    expect(check.errors.some(e => e.includes('usa a si mesmo'))).toBe(true);
  });

  it('rejects using itself', () => {
    const check = validateCustomRoll('Eu', '{Eu}+1d6', [], []);
    expect(check.errors.some(e => e.includes('usa a si mesmo'))).toBe(true);
  });
});
