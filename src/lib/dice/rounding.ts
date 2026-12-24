// ============================================
// ROUNDING FUNCTIONS AND NUMBER FORMATTING
// ============================================

import type { RoundingFunction } from './parser';

const EPSILON = 1e-9;

/** Halves go away from zero: 2.5 -> 3, -2.5 -> -3 */
function roundHalfAway(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const magnitude = Math.abs(x);
  const whole = Math.floor(magnitude);
  const frac = magnitude - whole;
  return sign * (frac >= 0.5 - EPSILON ? whole + 1 : whole);
}

/** Halves go toward zero: 2.5 -> 2, -2.5 -> -2 (D&D convention) */
function roundHalfTowardZero(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const magnitude = Math.abs(x);
  const whole = Math.floor(magnitude);
  const frac = magnitude - whole;
  return sign * (frac > 0.5 + EPSILON ? whole + 1 : whole);
}

/** Halves go to the even number: 2.5 -> 2, 3.5 -> 4 */
function roundHalfEven(x: number): number {
  const whole = Math.floor(x);
  const frac = x - whole;
  if (Math.abs(frac - 0.5) > EPSILON) return frac < 0.5 ? whole : whole + 1;
  return whole % 2 === 0 ? whole : whole + 1;
}

/** Apply a rounding function to a value. All of them are non-decreasing, so the range of a formula can be rounded at its ends. */
export function applyRounding(name: RoundingFunction, x: number): number {
  switch (name) {
    case 'arredonda': return roundHalfAway(x);
    case 'arredondabaixo': return roundHalfTowardZero(x);
    case 'cima': return Math.ceil(x - EPSILON);
    case 'baixo': return Math.floor(x + EPSILON);
    case 'banco': return roundHalfEven(x);
  }
}

/** Display: whole numbers as they are, others with up to two decimals and a comma (3,5 or 2,33) */
export function formatNumber(x: number): string {
  if (Number.isInteger(x)) return String(x);
  const text = (Math.round(x * 100) / 100).toFixed(2).replace(/\.?0+$/, '');
  return text.replace('.', ',');
}
