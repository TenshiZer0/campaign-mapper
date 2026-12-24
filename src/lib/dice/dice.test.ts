import { describe, it, expect } from 'vitest';
import { parseDice, rollExpression, rollFormula, formatRollBreakdown, MAX_DICE, possibleRange, collectDiceNodes } from './index';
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
    expect(parsed('d20').root).toEqual({
      kind: 'dice', count: 1, sides: 20, dieKind: 'standard', keep: null,
    });
    expect(parsed('2d6+3').root).toMatchObject({ kind: 'binary', op: '+', left: { count: 2, sides: 6 }, right: { kind: 'const', value: 3 } });
    expect(parsed('2d20kh1').root).toMatchObject({ keep: { mode: 'kh', n: 1 } });
    expect(parsed('4d6dl1').root).toMatchObject({ keep: { mode: 'dl', n: 1 } });
    // Without a number, keep/drop means one die
    expect(parsed('2d6kh').root).toMatchObject({ keep: { mode: 'kh', n: 1 } });
  });

  it('ignores case and spaces around the formula', () => {
    expect(parsed('  2D6KH1  ').root).toMatchObject({ count: 2, sides: 6, keep: { mode: 'kh', n: 1 } });
  });

  it('maps d% to d100 (percentile) and 66 to d66', () => {
    expect(parsed('d%').root).toMatchObject({ sides: 100, dieKind: 'percentile' });
    expect(parsed('d100').root).toMatchObject({ sides: 100, dieKind: 'percentile' });
    expect(parsed('1d66').root).toMatchObject({ sides: 66, dieKind: 'd66' });
  });

  it('builds the expression tree with * before + and -', () => {
    // 2d6*10+1d20 is (2d6*10) + 1d20
    expect(parsed('2d6*10+1d20').root).toMatchObject({
      kind: 'binary', op: '+',
      left: { kind: 'binary', op: '*', left: { count: 2, sides: 6 }, right: { kind: 'const', value: 10 } },
      right: { count: 1, sides: 20 },
    });
    // 10-2-3 is (10-2)-3, subtraction is left to right
    expect(parsed('10-2-3').root).toMatchObject({ op: '-', left: { op: '-' }, right: { value: 3 } });
  });

  it('accepts parentheses and unary minus', () => {
    expect(parsed('(1d6+1)*10').root).toMatchObject({ kind: 'binary', op: '*', left: { op: '+' } });
    expect(parsed('-1d4').root).toMatchObject({ kind: 'neg' });
    expect(parsed('5-(-2)').root).toMatchObject({ op: '-', right: { kind: 'neg' } });
    // spaces around operators are fine
    expect(parsed('2d6 + 3').root).toMatchObject({ op: '+', right: { value: 3 } });
    expect(parsed(' ( 1d6 + 1 ) * 10 ').root).toMatchObject({ op: '*' });
    expect(parsed('5-(2+1)').root).toMatchObject({ op: '-', right: { op: '+' } });
  });

  it('rejects malformed or out-of-range formulas with a message', () => {
    for (const bad of ['', '   ', '2d', '0d6', 'd1', 'd0', '2d6kh3', '2d6x', '2d6+', '+', 'abc',
      '2d66', '1d66kh1', '2d6**1', '(2d6', '2d6++1', '2d6--1', '2d6+-1', '2*-1', '--1',
      '2d6 3', '2 3', '2d 6', '2 d6', '2d6 kh1', '2d6kh 1', '+1d6', '2d6)', '()', '2*', '*2',
      `${MAX_DICE + 1}d6`, '1d1001', '2d6*(1d6']) {
      const res = parseDice(bad);
      expect(res.ok, `expected "${bad}" to fail`).toBe(false);
      if (!res.ok) expect(res.error.length).toBeGreaterThan(0);
    }
  });
});

describe('rollExpression', () => {
  it('sums plain dice', () => {
    expect(rollExpression(parsed('2d6'), fixed([r(1, 6), r(6, 6)])).total).toBe(7);
  });

  it('computes 2d6*10+1d6 as in the example: 2, 4 -> 2*10+4 = 24', () => {
    const res = rollExpression(parsed('1d6*10+1d6'), fixed([r(2, 6), r(4, 6)]));
    expect(res.total).toBe(24);
    expect(formatRollBreakdown(res)).toBe('2*10+4 = 24');
  });

  it('applies subtraction and multiplication with precedence', () => {
    // 2*3+4 = 10, not 2*(3+4)
    expect(rollExpression(parsed('1d6*1d6+1d6'), fixed([r(2, 6), r(3, 6), r(4, 6)])).total).toBe(10);
    // 10 - 4*2 = 2
    expect(rollExpression(parsed('10-1d6*2'), fixed([r(4, 6)])).total).toBe(2);
    // (3+5)*2 = 16 with the parentheses
    expect(rollExpression(parsed('(1d6+1d6)*2'), fixed([r(3, 6), r(5, 6)])).total).toBe(16);
  });

  it('shows parentheses in the breakdown only when needed', () => {
    const res = rollExpression(parsed('(1d6+1d6)*2-1d6'), fixed([r(3, 6), r(5, 6), r(1, 6)]));
    expect(res.total).toBe(15);
    expect(formatRollBreakdown(res)).toBe('(3+5)*2-1 = 15');
    const minus = rollExpression(parsed('5-(1d6+1)'), fixed([r(2, 6)]));
    expect(formatRollBreakdown(minus)).toBe('5-(2+1) = 2');
  });

  it('keeps the highest and lowest dice', () => {
    const kh = rollExpression(parsed('2d20kh1'), fixed([r(7, 20), r(14, 20)]));
    expect(kh.total).toBe(14);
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

  it('marks dropped dice and leaves them out of the breakdown', () => {
    const res = rollExpression(parsed('2d20kh1'), fixed([r(7, 20), r(14, 20)]));
    expect(collectDiceNodes(res.root)[0].dice.map(d => d.dropped)).toEqual([true, false]);
    expect(formatRollBreakdown(res)).toBe('14 = 14');
  });

  it('rolls d100 as two d10: tens and units, with 00 + 0 = 100', () => {
    const digit = (d: number) => (d + 0.5) / 10;
    const res = rollExpression(parsed('d100'), fixed([digit(3), digit(7)]));
    expect(res.total).toBe(37);
    expect(collectDiceNodes(res.root)[0].dice[0].parts).toEqual([3, 7]);
    expect(rollExpression(parsed('d100'), fixed([digit(0), digit(0)])).total).toBe(100);
  });

  it('rolls d66 as two d6: tens and units', () => {
    const res = rollExpression(parsed('1d66'), fixed([r(3, 6), r(4, 6)]));
    expect(res.total).toBe(34);
    expect(collectDiceNodes(res.root)[0].dice[0].parts).toEqual([3, 4]);
  });
});

describe('possibleRange', () => {
  const range = (f: string) => possibleRange(parsed(f));

  it('uses face bounds for plain dice and constants', () => {
    expect(range('2d6')).toEqual({ min: 2, max: 12 });
    expect(range('2d6+3')).toEqual({ min: 5, max: 15 });
    expect(range('1d20-2')).toEqual({ min: -1, max: 18 });
    expect(range('1d6+1d4-2')).toEqual({ min: 0, max: 8 });
  });

  it('gives 21 to 140 for 2d6*10+1d20 (min 2*10+1, max 12*10+20)', () => {
    expect(range('2d6*10+1d20')).toEqual({ min: 21, max: 140 });
  });

  it('handles subtraction and negatives', () => {
    expect(range('10-1d6')).toEqual({ min: 4, max: 9 });
    expect(range('-1d4')).toEqual({ min: -4, max: -1 });
    expect(range('5-(1d6+1)')).toEqual({ min: -2, max: 3 });
  });

  it('counts only kept dice for keep and drop', () => {
    expect(range('2d20kh1')).toEqual({ min: 1, max: 20 });
    expect(range('3d6dl1')).toEqual({ min: 2, max: 12 });
    expect(range('4d6dl1')).toEqual({ min: 3, max: 18 });
  });

  it('uses 1-100 for d% and 11-66 for d66', () => {
    expect(range('d%')).toEqual({ min: 1, max: 100 });
    expect(range('1d66')).toEqual({ min: 11, max: 66 });
  });
});

describe('rollFormula', () => {
  it('returns the error instead of throwing', () => {
    expect(rollFormula('2d6kh9').ok).toBe(false);
  });

  it('stays in range over many rolls', () => {
    for (let i = 0; i < 2000; i++) {
      const d100 = rollFormula('d%');
      const d66 = rollFormula('1d66');
      const d20 = rollFormula('2d20kh1');
      const pos = rollFormula('2d6*10+1d20');
      if (!d100.ok || !d66.ok || !d20.ok || !pos.ok) throw new Error('should parse');
      expect(d100.result.total).toBeGreaterThanOrEqual(1);
      expect(d100.result.total).toBeLessThanOrEqual(100);
      expect(d66.result.total).toBeGreaterThanOrEqual(11);
      expect(d66.result.total).toBeLessThanOrEqual(66);
      expect(d20.result.total).toBeGreaterThanOrEqual(1);
      expect(d20.result.total).toBeLessThanOrEqual(20);
      expect(pos.result.total).toBeGreaterThanOrEqual(21);
      expect(pos.result.total).toBeLessThanOrEqual(140);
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
