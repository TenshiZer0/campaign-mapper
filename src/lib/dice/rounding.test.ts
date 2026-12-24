import { describe, it, expect } from 'vitest';
import { rollFormula, parseDice, possibleRange, validateCustomRoll, formatRollBreakdown, applyRounding, formatNumber } from './index';

function fixed(values: number[]) {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)];
}
const r = (face: number, sides: number) => (face - 0.5) / sides;

/** Total of a formula with no dice */
function total(formula: string): number {
  const res = rollFormula(formula);
  if (!res.ok) throw new Error(res.error);
  return res.result.total;
}

describe('rounding modes', () => {
  it('arredonda rounds halves away from zero', () => {
    expect(applyRounding('arredonda', 2.5)).toBe(3);
    expect(applyRounding('arredonda', 2.4)).toBe(2);
    expect(applyRounding('arredonda', -2.5)).toBe(-3);
  });

  it('arredondaBaixo rounds halves toward zero (D&D)', () => {
    expect(applyRounding('arredondabaixo', 2.5)).toBe(2);
    expect(applyRounding('arredondabaixo', 2.6)).toBe(3);
    expect(applyRounding('arredondabaixo', -2.5)).toBe(-2);
  });

  it('cima always rounds up and baixo always rounds down', () => {
    expect(applyRounding('cima', 2.1)).toBe(3);
    expect(applyRounding('cima', -2.1)).toBe(-2);
    expect(applyRounding('cima', 2)).toBe(2);
    expect(applyRounding('baixo', 2.9)).toBe(2);
    expect(applyRounding('baixo', -2.1)).toBe(-3);
  });

  it('banco rounds halves to the even number', () => {
    expect(applyRounding('banco', 2.5)).toBe(2);
    expect(applyRounding('banco', 3.5)).toBe(4);
    expect(applyRounding('banco', 2.4)).toBe(2);
    expect(applyRounding('banco', 2.6)).toBe(3);
  });

  it('is exact for values that are already whole', () => {
    for (const name of ['arredonda', 'arredondabaixo', 'cima', 'baixo', 'banco'] as const) {
      expect(applyRounding(name, 7)).toBe(7);
      expect(applyRounding(name, -7)).toBe(-7);
    }
  });
});

describe('division', () => {
  it('keeps decimals and shows two of them with a comma', () => {
    expect(total('7/2')).toBe(3.5);
    expect(formatNumber(3.5)).toBe('3,5');
    expect(formatNumber(2 / 3)).toBe('0,67');
    expect(formatNumber(4)).toBe('4');
  });

  it('shows the exact value in the breakdown', () => {
    const res = rollFormula('7/2');
    if (!res.ok) throw new Error('roll');
    expect(formatRollBreakdown(res.result)).toBe('7/2 = 3,5');
  });

  it('keeps full precision until a rounding function', () => {
    expect(total('1/3*3')).toBe(1);
    expect(total('cima(1/3*3)')).toBe(1);
    expect(total('cima(7/2)')).toBe(4);
    expect(total('baixo(7/2)')).toBe(3);
    expect(total('arredondaBaixo(5/2)')).toBe(2);
    expect(total('banco(5/2)')).toBe(2);
  });

  it('rounds a dice result', () => {
    // 1d20 -> 7; 7/2 = 3.5; cima -> 4
    const res = rollFormula('cima(1d20/2)', fixed([r(7, 20)]));
    expect(res.ok && res.result.total).toBe(4);
    const half = rollFormula('1d20/2', fixed([r(7, 20)]));
    expect(half.ok && half.result.total).toBe(3.5);
  });

  it('refuses division by zero when rolling', () => {
    const res = rollFormula('6/0');
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain('Divisão por zero');
  });

  it('refuses a divisor that can be zero', () => {
    const check = validateCustomRoll('Risco', '6/(1d6-1)', []);
    expect(check.errors.some(e => e.includes('dividir por zero'))).toBe(true);
  });
});

describe('syntax of rounding functions', () => {
  it('reads the five names, ignoring case', () => {
    expect(parseDice('CIMA(7/2)').ok).toBe(true);
    expect(parseDice('arredondaBaixo(7/2)').ok).toBe(true);
    expect(parseDice('arredondabaixo(7/2)').ok).toBe(true);
  });

  it('rejects unknown names and missing parentheses', () => {
    const unknown = parseDice('arredondar(7/2)');
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) expect(unknown.error).toContain('arredonda, arredondaBaixo, cima, baixo ou banco');
    const noParens = parseDice('cima 7');
    expect(noParens.ok).toBe(false);
  });
});

describe('possible range with division', () => {
  const range = (f: string) => {
    const p = parseDice(f);
    if (!p.ok) throw new Error(p.error);
    return possibleRange(p.expression);
  };

  it('uses the ends of the quotient', () => {
    expect(range('2d6/2')).toEqual({ min: 1, max: 6 });
    expect(range('cima(1d20/3)')).toEqual({ min: 1, max: 7 });
  });
});

describe('decimal warning in custom rolls', () => {
  it('warns when a formula can give decimals', () => {
    const check = validateCustomRoll('Metade', '1d20/2', []);
    expect(check.errors).toEqual([]);
    expect(check.warnings.some(w => w.includes('decimais'))).toBe(true);
  });

  it('does not warn when a rounding function makes it whole', () => {
    const check = validateCustomRoll('Metade', 'cima(1d20/2)', []);
    expect(check.warnings).toEqual([]);
  });
});
