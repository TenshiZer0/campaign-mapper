// ============================================
// CUSTOM DICE ROLLS: validation, ranges, import/export
// ============================================

import type { RollRange } from '../types';
import { parseDice, type DiceExpression, type ExprNode } from './parser';

export const MAX_ROLL_NAME = 60;
export const CUSTOM_ROLLS_FORMAT = 'campaign-mapper-custom-rolls';

/** Values as the user types them in the editor */
export interface RangeDraft {
  min: string;
  max: string;
  text: string;
}

/** Validated values ready to save (no ids) */
export interface CustomRollValues {
  name: string;
  formula: string;
  ranges: { min: number; max: number; text: string }[];
}

export interface ValidationResult {
  errors: string[];
  warnings: string[];
  /** Smallest and largest total the formula can give, when the formula parses */
  possible?: { min: number; max: number };
}

/** Lowest and highest face of one die */
function faceBounds(node: { dieKind: string; sides: number }): { lo: number; hi: number } {
  if (node.dieKind === 'd66') return { lo: 11, hi: 66 };
  if (node.dieKind === 'percentile') return { lo: 1, hi: 100 };
  return { lo: 1, hi: node.sides };
}

interface Interval {
  lo: number;
  hi: number;
}

/** Smallest and largest value of a node, by interval arithmetic */
function nodeRange(node: ExprNode): Interval {
  switch (node.kind) {
    case 'const':
      return { lo: node.value, hi: node.value };
    case 'neg': {
      const inner = nodeRange(node.operand);
      return { lo: -inner.hi, hi: -inner.lo };
    }
    case 'dice': {
      const { lo, hi } = faceBounds(node);
      // Keep and drop change how many dice count: kh/kl keep n; dh/dl keep count - n
      const kept = node.keep
        ? (node.keep.mode === 'kh' || node.keep.mode === 'kl' ? node.keep.n : node.count - node.keep.n)
        : node.count;
      return { lo: kept * lo, hi: kept * hi };
    }
    case 'binary': {
      const a = nodeRange(node.left);
      const b = nodeRange(node.right);
      if (node.op === '+') return { lo: a.lo + b.lo, hi: a.hi + b.hi };
      if (node.op === '-') return { lo: a.lo - b.hi, hi: a.hi - b.lo };
      const products = [a.lo * b.lo, a.lo * b.hi, a.hi * b.lo, a.hi * b.hi];
      return { lo: Math.min(...products), hi: Math.max(...products) };
    }
  }
}

/**
 * Smallest and largest total a formula can give.
 * Example: 2d6*10+1d20 gives 21 (2*10+1) to 140 (12*10+20).
 */
export function possibleRange(expression: DiceExpression): { min: number; max: number } {
  const range = nodeRange(expression.root);
  return { min: range.lo, max: range.hi };
}

/** Whole number from user input, or null */
function toInteger(text: string): number | null {
  const trimmed = text.trim();
  return /^-?\d+$/.test(trimmed) ? Number(trimmed) : null;
}

/** Check a draft from the editor or an import. Errors block saving; warnings do not. */
export function validateCustomRoll(name: string, formula: string, ranges: RangeDraft[]): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const cleanName = name.trim();
  if (cleanName === '') errors.push('Dê um nome ao dado.');
  if (cleanName.length > MAX_ROLL_NAME) errors.push(`O nome pode ter até ${MAX_ROLL_NAME} caracteres.`);

  let possible: { min: number; max: number } | undefined;
  const parsed = parseDice(formula);
  if (!parsed.ok) {
    errors.push(parsed.error);
  } else {
    possible = possibleRange(parsed.expression);
  }

  const numeric: { index: number; min: number; max: number }[] = [];
  ranges.forEach((range, index) => {
    const label = `Faixa ${index + 1}`;
    const min = toInteger(range.min);
    const max = toInteger(range.max);
    if (min === null || max === null) {
      errors.push(`${label}: informe números inteiros nos campos De e Até.`);
    } else if (min > max) {
      errors.push(`${label}: o valor De é maior que o valor Até.`);
    } else {
      numeric.push({ index, min, max });
      if (possible) {
        if (max < possible.min || min > possible.max) {
          warnings.push(`${label}: a fórmula nunca dá esse intervalo (possível de ${possible.min} a ${possible.max}).`);
        } else if (min < possible.min || max > possible.max) {
          warnings.push(`${label}: parte do intervalo fica fora do alcance (possível de ${possible.min} a ${possible.max}).`);
        }
      }
    }
    if (range.text.trim() === '') {
      errors.push(`${label}: escreva o texto que aparece nesse resultado.`);
    }
  });

  // Bands must not share a value, or one total would have two texts
  const byMin = [...numeric].sort((a, b) => a.min - b.min);
  for (let i = 1; i < byMin.length; i++) {
    const before = byMin[i - 1];
    const after = byMin[i];
    if (after.min <= before.max) {
      errors.push(`Faixas ${before.index + 1} e ${after.index + 1} se sobrepõem.`);
    }
  }

  return { errors, warnings, possible };
}

/** The text for a total, or undefined when no band covers it */
export function findRange(ranges: RollRange[], total: number): RollRange | undefined {
  return ranges.find(r => total >= r.min && total <= r.max);
}

// ============================================
// IMPORT / EXPORT (JSON file)
// ============================================

export function serializeCustomRolls(rolls: { name: string; formula: string; ranges: RollRange[] }[]): string {
  return JSON.stringify({
    format: CUSTOM_ROLLS_FORMAT,
    version: 1,
    rolls: rolls.map(r => ({
      name: r.name,
      formula: r.formula,
      ranges: r.ranges.map(({ min, max, text }) => ({ min, max, text })),
    })),
  }, null, 2);
}

export type ParseCustomRollsResult =
  | { ok: true; rolls: CustomRollValues[] }
  | { ok: false; error: string };

/** Read an exported file. Rejects the whole file if any roll is invalid. */
export function parseCustomRollsFile(text: string): ParseCustomRollsResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'O arquivo não é um JSON válido.' };
  }

  const file = data as { format?: unknown; rolls?: unknown };
  if (!file || file.format !== CUSTOM_ROLLS_FORMAT || !Array.isArray(file.rolls)) {
    return { ok: false, error: 'Este arquivo não é uma lista de dados personalizados.' };
  }

  const rolls: CustomRollValues[] = [];
  for (const raw of file.rolls as Record<string, unknown>[]) {
    const name = typeof raw?.name === 'string' ? raw.name : '';
    const formula = typeof raw?.formula === 'string' ? raw.formula : '';
    const rawRanges = Array.isArray(raw?.ranges) ? raw.ranges as Record<string, unknown>[] : [];
    const drafts: RangeDraft[] = rawRanges.map(r => ({
      min: String(r?.min ?? ''),
      max: String(r?.max ?? ''),
      text: typeof r?.text === 'string' ? r.text : '',
    }));

    const check = validateCustomRoll(name, formula, drafts);
    if (check.errors.length > 0) {
      return { ok: false, error: `Dado "${name || '(sem nome)'}": ${check.errors[0]}` };
    }
    rolls.push({
      name: name.trim(),
      formula: formula.replace(/\s+/g, ''),
      ranges: drafts.map(d => ({ min: Number(d.min), max: Number(d.max), text: d.text.trim() })),
    });
  }

  return { ok: true, rolls };
}
