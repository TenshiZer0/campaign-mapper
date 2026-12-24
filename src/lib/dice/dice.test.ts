import { describe, it, expect } from 'vitest';
import { parseDice, rollExpression, rollFormula, formatRollBreakdown, MAX_DICE } from './index';
import { rollDice } from '../generator/tableSystem';

/** Random source that returns the given values in order (repeats the last one) */
function fixed(values: number[]) {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)];
}

/** The random value that makes a die with `sides` faces land on `face` */
const r = (face: number, sides: number) => (face - 0.5) / sides;

function parsed(formula: string) {
  const res = parseDice(formula);
  if (!res.ok) throw new Error(res.error);
  return res.expression;
}

describe('parseDice', () => {
  it('accepts the common forms', () => {
    expect(parsed('d20').terms).toEqual([
      { kind: 'dice', sign: 1, count: 1, sides: 20, dieKind: 'standard', keep: null },
    ]);
    expect(parsed('2d6+3').terms).toMatchObject([
      { count: 2, sides: 6 },
      { kind: 'const', sign: 1, value: 3 },
    ]);
    expect(parsed('2d20kh1').terms[0]).toMatchObject({ keep: { mode: 'kh', n: 1 } });
    expect(parsed('4d6dl1').terms[0]).toMatchObject({ keep: { mode: 'dl', n: 1 } });
    // Without a number, keep/drop means one die
    expect(parsed('2d6kh').terms[0]).toMatchObject({ keep: { mode: 'kh', n: 1 } });
    expect(parsed('1d20+1d4-2').terms.map(t => t.sign)).toEqual([1, 1, -1]);
  });

  it('ignores case and spaces', () => {
    expect(parsed(' 2 D6 KH 1 ').terms[0]).toMatchObject({ count: 2, sides: 6, keep: { mode: 'kh', n: 1 } });
  });

  it('maps d% to d100 (percentile) and 66 to d66', () => {
    expect(parsed('d%').terms[0]).toMatchObject({ sides: 100, dieKind: 'percentile' });
    expect(parsed('d100').terms[0]).toMatchObject({ sides: 100, dieKind: 'percentile' });
    expect(parsed('1d66').terms[0]).toMatchObject({ sides: 66, dieKind: 'd66' });
  });

  it('rejects malformed or out-of-range formulas with a message', () => {
    for (const bad of ['', '   ', '2d', '0d6', 'd1', 'd0', '2d6kh3', '2d6x', '2d6+', 'abc',
      '2d66', '1d66kh1', '2d6++1', `${MAX_DICE + 1}d6`, '1d1001']) {
      const res = parseDice(bad);
      expect(res.ok, `expected "${bad}" to fail`).toBe(false);
      if (!res.ok) expect(res.error.length).toBeGreaterThan(0);
    }
  });
});

describe('rollExpression', () => {
  it('sums plain dice', () => {
    // 1d6 -> 1 and 6
    const res = rollExpression(parsed('2d6'), fixed([r(1, 6), r(6, 6)]));
    expect(res.total).toBe(7);
  });

  it('keeps the highest and lowest dice', () => {
    const kh = rollExpression(parsed('2d20kh1'), fixed([r(7, 20), r(14, 20)]));
    expect(kh.total).toBe(14);
    expect(kh.terms[0]).toMatchObject({ kind: 'dice', subtotal: 14 });
    const kl = rollExpression(parsed('2d20kl1'), fixed([r(7, 20), r(14, 20)]));
    expect(kl.total).toBe(7);
  });

  it('drops the highest and lowest dice', () => {
    // 3d6 -> 2, 5, 3
    const faces = [r(2, 6), r(5, 6), r(3, 6)];
    expect(rollExpression(parsed('3d6dl1'), fixed(faces)).total).toBe(8);
    expect(rollExpression(parsed('3d6dh1'), fixed(faces)).total).toBe(5);
    expect(rollExpression(parsed('3d6kh2'), fixed(faces)).total).toBe(8);
  });

  it('marks dropped dice in the breakdown', () => {
    const res = rollExpression(parsed('2d20kh1'), fixed([r(7, 20), r(14, 20)]));
    expect(res.terms[0].kind === 'dice' && res.terms[0].dice.map(d => d.dropped)).toEqual([true, false]);
    expect(formatRollBreakdown(res)).toBe('2d20kh1 [~7~, 14] = 14');
  });

  it('applies signs and constants', () => {
    // 1d6 -> 4, 1d4 -> 2 ; 1d20+1d4-2 = 20? no: 4 + 2 - 2 = 4
    const res = rollExpression(parsed('1d6+1d4-2'), fixed([r(4, 6), r(2, 4)]));
    expect(res.total).toBe(4);
  });

  it('rolls d100 as two d10: tens and units, with 00 + 0 = 100', () => {
    const digit = (d: number) => (d + 0.5) / 10;
    const res = rollExpression(parsed('d100'), fixed([digit(3), digit(7)]));
    expect(res.total).toBe(37);
    const die = res.terms[0].kind === 'dice' ? res.terms[0].dice[0] : null;
    expect(die?.parts).toEqual([3, 7]);

    const hundred = rollExpression(parsed('d100'), fixed([digit(0), digit(0)]));
    expect(hundred.total).toBe(100);
  });

  it('rolls d66 as two d6: tens and units', () => {
    const res = rollExpression(parsed('1d66'), fixed([r(3, 6), r(4, 6)]));
    expect(res.total).toBe(34);
    expect(res.terms[0].kind === 'dice' && res.terms[0].dice[0].parts).toEqual([3, 4]);
  });
});

describe('rollFormula', () => {
  it('returns the error instead of throwing', () => {
    const res = rollFormula('2d6kh9');
    expect(res.ok).toBe(false);
  });

  it('stays in range over many rolls', () => {
    for (let i = 0; i < 2000; i++) {
      const d100 = rollFormula('d%');
      const d66 = rollFormula('1d66');
      const d20 = rollFormula('2d20kh1');
      if (!d100.ok || !d66.ok || !d20.ok) throw new Error('should parse');
      expect(d100.result.total).toBeGreaterThanOrEqual(1);
      expect(d100.result.total).toBeLessThanOrEqual(100);
      expect(d66.result.total).toBeGreaterThanOrEqual(11);
      expect(d66.result.total).toBeLessThanOrEqual(66);
      const [t, u] = d66.result.terms[0].kind === 'dice' ? d66.result.terms[0].dice[0].parts! : [0, 0];
      expect(t).toBeGreaterThanOrEqual(1);
      expect(u).toBeGreaterThanOrEqual(1);
      expect(d20.result.total).toBeGreaterThanOrEqual(1);
      expect(d20.result.total).toBeLessThanOrEqual(20);
    }
  });
});

describe('rollDice (table compatibility)', () => {
  it('still rolls the formulas the generator tables use', () => {
    for (let i = 0; i < 200; i++) {
      expect(rollDice('1d6')).toBeGreaterThanOrEqual(1);
      expect(rollDice('2d6+1')).toBeGreaterThanOrEqual(3);
      expect(rollDice('1d100')).toBeLessThanOrEqual(100);
    }
  });

  it('throws on an invalid formula, as before', () => {
    expect(() => rollDice('nope')).toThrow();
  });
});
