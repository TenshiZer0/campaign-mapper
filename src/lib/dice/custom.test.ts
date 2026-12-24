import { describe, it, expect } from 'vitest';
import {
  validateCustomRoll,
  possibleRange,
  findRange,
  serializeCustomRolls,
  parseCustomRollsFile,
  CUSTOM_ROLLS_FORMAT,
  type RangeDraft,
} from './custom';
import { parseDice } from './parser';

const band = (min: string, max: string, text = 'texto'): RangeDraft => ({ min, max, text });

function bounds(formula: string) {
  const res = parseDice(formula);
  if (!res.ok) throw new Error(res.error);
  return possibleRange(res.expression);
}

describe('possibleRange', () => {
  it('uses face bounds for plain dice and constants', () => {
    expect(bounds('2d6')).toEqual({ min: 2, max: 12 });
    expect(bounds('2d6+3')).toEqual({ min: 5, max: 15 });
    expect(bounds('1d20-2')).toEqual({ min: -1, max: 18 });
    expect(bounds('1d6+1d4-2')).toEqual({ min: 0, max: 8 });
  });

  it('counts only kept dice for keep and drop', () => {
    expect(bounds('2d20kh1')).toEqual({ min: 1, max: 20 });
    expect(bounds('2d20kl1')).toEqual({ min: 1, max: 20 });
    expect(bounds('3d6dl1')).toEqual({ min: 2, max: 12 }); // keeps 2 dice
    expect(bounds('3d6kh2')).toEqual({ min: 2, max: 12 });
    expect(bounds('4d6dl1')).toEqual({ min: 3, max: 18 });
  });

  it('uses 1-100 for d% and 11-66 for d66', () => {
    expect(bounds('d%')).toEqual({ min: 1, max: 100 });
    expect(bounds('1d66')).toEqual({ min: 11, max: 66 });
  });
});

describe('validateCustomRoll', () => {
  it('accepts a valid roll with bands', () => {
    const r = validateCustomRoll('Estrada', '2d6', [band('2', '5'), band('6', '12')]);
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.possible).toEqual({ min: 2, max: 12 });
  });

  it('blocks overlapping bands, even when listed out of order', () => {
    const r = validateCustomRoll('x', '2d6', [band('6', '9'), band('2', '6')]);
    expect(r.errors.some(e => e.includes('se sobrepõem'))).toBe(true);
  });

  it('allows adjacent bands', () => {
    const r = validateCustomRoll('x', '2d6', [band('2', '5'), band('6', '12')]);
    expect(r.errors).toEqual([]);
  });

  it('blocks reversed bounds, non-integers, empty text and missing names', () => {
    expect(validateCustomRoll('x', '2d6', [band('5', '2')]).errors.length).toBeGreaterThan(0);
    expect(validateCustomRoll('x', '2d6', [band('1.5', '3')]).errors.length).toBeGreaterThan(0);
    expect(validateCustomRoll('x', '2d6', [band('2', '3', '  ')]).errors.length).toBeGreaterThan(0);
    expect(validateCustomRoll('   ', '2d6', []).errors.length).toBeGreaterThan(0);
  });

  it('blocks an invalid formula', () => {
    const r = validateCustomRoll('x', '2d6kh9', []);
    expect(r.errors.length).toBeGreaterThan(0);
    expect(r.possible).toBeUndefined();
  });

  it('warns, but does not block, bands outside the possible range', () => {
    const outside = validateCustomRoll('x', '2d6', [band('20', '30')]);
    expect(outside.errors).toEqual([]);
    expect(outside.warnings.length).toBe(1);

    const partly = validateCustomRoll('x', '2d6', [band('10', '30')]);
    expect(partly.errors).toEqual([]);
    expect(partly.warnings.length).toBe(1);
  });
});

describe('findRange', () => {
  const ranges = [
    { id: 'a', min: 2, max: 5, text: 'nada' },
    { id: 'b', min: 6, max: 12, text: 'emboscada' },
  ];
  it('finds the band at both edges and returns undefined in gaps', () => {
    expect(findRange(ranges, 2)?.text).toBe('nada');
    expect(findRange(ranges, 5)?.text).toBe('nada');
    expect(findRange(ranges, 6)?.text).toBe('emboscada');
    expect(findRange(ranges, 12)?.text).toBe('emboscada');
    expect(findRange(ranges, 1)).toBeUndefined();
    expect(findRange([], 3)).toBeUndefined();
  });
});

describe('import and export', () => {
  const rolls = [
    {
      id: 'x', name: 'Estrada', formula: '2d6', createdAt: '', updatedAt: '',
      ranges: [{ id: 'r', min: 2, max: 5, text: 'Nada\nacontece' }],
    },
  ];

  it('round-trips through the file format', () => {
    const text = serializeCustomRolls(rolls);
    expect(JSON.parse(text).format).toBe(CUSTOM_ROLLS_FORMAT);
    const back = parseCustomRollsFile(text);
    expect(back).toEqual({
      ok: true,
      rolls: [{ name: 'Estrada', formula: '2d6', ranges: [{ min: 2, max: 5, text: 'Nada\nacontece' }] }],
    });
  });

  it('rejects files that are not ours or are invalid', () => {
    expect(parseCustomRollsFile('not json').ok).toBe(false);
    expect(parseCustomRollsFile('{"format":"outro","rolls":[]}').ok).toBe(false);
    const bad = JSON.stringify({
      format: CUSTOM_ROLLS_FORMAT,
      rolls: [{ name: 'Ruim', formula: '2d6', ranges: [{ min: 2, max: 9, text: 'a' }, { min: 5, max: 6, text: 'b' }] }],
    });
    const res = parseCustomRollsFile(bad);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain('Ruim');
  });
});
