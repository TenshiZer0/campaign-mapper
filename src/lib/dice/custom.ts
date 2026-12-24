// ============================================
// CUSTOM DICE ROLLS: validation, ranges, import/export
// ============================================

import type { RollRange } from '../types';
import { parseDice, type DiceExpression, type ExprNode, type FormulaResolver } from './parser';
import { RollError } from './roller';
import { applyRounding } from './rounding';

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
function nodeRange(node: ExprNode, resolve: FormulaResolver | undefined, stack: string[]): Interval {
  switch (node.kind) {
    case 'const':
      return { lo: node.value, hi: node.value };
    case 'neg': {
      const inner = nodeRange(node.operand, resolve, stack);
      return { lo: -inner.hi, hi: -inner.lo };
    }
    case 'ref': {
      if (stack.includes(node.name)) throw new RollError(`O dado {${node.name}} usa a si mesmo.`);
      const formula = resolve?.(node.name);
      if (formula === undefined) throw new RollError(`Dado {${node.name}} não existe neste mapa.`);
      const parsed = parseDice(formula);
      if (!parsed.ok) throw new RollError(`Dado {${node.name}}: ${parsed.error}`);
      return nodeRange(parsed.expression.root, resolve, [...stack, node.name]);
    }
    case 'dice': {
      const { lo, hi } = faceBounds(node);
      // Keep and drop change how many dice count: kh/kl keep n; dh/dl keep count - n
      const kept = node.keep
        ? (node.keep.mode === 'kh' || node.keep.mode === 'kl' ? node.keep.n : node.count - node.keep.n)
        : node.count;
      return { lo: kept * lo, hi: kept * hi };
    }
    case 'func': {
      // Every rounding function is non-decreasing, so its range comes from the ends
      const inner = nodeRange(node.operand, resolve, stack);
      return { lo: applyRounding(node.name, inner.lo), hi: applyRounding(node.name, inner.hi) };
    }
    case 'binary': {
      const a = nodeRange(node.left, resolve, stack);
      const b = nodeRange(node.right, resolve, stack);
      if (node.op === '+') return { lo: a.lo + b.lo, hi: a.hi + b.hi };
      if (node.op === '-') return { lo: a.lo - b.hi, hi: a.hi - b.lo };
      if (node.op === '/') {
        // Dividing by a range that touches zero has no finite result
        if (b.lo <= 0 && b.hi >= 0) throw new RollError('Esta fórmula pode dividir por zero.');
        const quotients = [a.lo / b.lo, a.lo / b.hi, a.hi / b.lo, a.hi / b.hi];
        return { lo: Math.min(...quotients), hi: Math.max(...quotients) };
      }
      const products = [a.lo * b.lo, a.lo * b.hi, a.hi * b.lo, a.hi * b.hi];
      return { lo: Math.min(...products), hi: Math.max(...products) };
    }
  }
}

/**
 * True when the formula always gives a whole number. Division can give
 * decimals; rounding functions and saved rolls that are whole keep it whole.
 */
export function alwaysWhole(node: ExprNode, resolve?: FormulaResolver, stack: string[] = []): boolean {
  switch (node.kind) {
    case 'const':
    case 'dice':
      return true;
    case 'neg':
      return alwaysWhole(node.operand, resolve, stack);
    case 'func':
      return true;
    case 'binary':
      if (node.op === '/') return false;
      return alwaysWhole(node.left, resolve, stack) && alwaysWhole(node.right, resolve, stack);
    case 'ref': {
      if (stack.includes(node.name)) return true; // the cycle itself is reported elsewhere
      const formula = resolve?.(node.name);
      if (formula === undefined) return true;
      const parsed = parseDice(formula);
      return parsed.ok ? alwaysWhole(parsed.expression.root, resolve, [...stack, node.name]) : true;
    }
  }
}

/**
 * Smallest and largest total a formula can give.
 * Example: 2d6*10+1d20 gives 21 (2*10+1) to 140 (12*10+20).
 */
export function possibleRange(
  expression: DiceExpression,
  resolve?: FormulaResolver,
  stack: string[] = []
): { min: number; max: number } {
  const range = nodeRange(expression.root, resolve, stack);
  return { min: range.lo, max: range.hi };
}

/** Name used to find saved rolls: ignores case and spaces at the ends */
export function normalizeRollName(name: string): string {
  return name.trim().toLowerCase();
}

/** Formula of a saved roll by name, among the given rolls */
export function resolverFor(rolls: { id: string; name: string; formula: string }[], exceptId?: string): FormulaResolver {
  return (name: string) => {
    const wanted = normalizeRollName(name);
    return rolls.find(r => r.id !== exceptId && normalizeRollName(r.name) === wanted)?.formula;
  };
}

/** Whole number from user input, or null */
function toInteger(text: string): number | null {
  const trimmed = text.trim();
  return /^-?\d+$/.test(trimmed) ? Number(trimmed) : null;
}

/** Check a draft from the editor or an import. Errors block saving; warnings do not. */
/**
 * Check a draft from the editor or an import. Errors block saving; warnings do not.
 * others: the other saved rolls of the map (for names and {references}); ownId is the roll being edited.
 * checkReferences: false for imports, whose references may point at rolls not loaded yet.
 */
export function validateCustomRoll(
  name: string,
  formula: string,
  ranges: RangeDraft[],
  others: { id: string; name: string; formula: string }[] = [],
  ownId?: string,
  checkReferences = true
): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const cleanName = name.trim();
  if (cleanName === '') errors.push('Dê um nome ao dado.');
  if (cleanName.length > MAX_ROLL_NAME) errors.push(`O nome pode ter até ${MAX_ROLL_NAME} caracteres.`);
  if (cleanName !== '' && others.some(r => r.id !== ownId && normalizeRollName(r.name) === normalizeRollName(cleanName))) {
    errors.push('Já existe um dado com este nome neste mapa.');
  }

  let possible: { min: number; max: number } | undefined;
  const parsed = parseDice(formula);
  if (!parsed.ok) {
    errors.push(parsed.error);
  } else if (checkReferences) {
    try {
      possible = possibleRange(parsed.expression, resolverFor(others, ownId), cleanName ? [cleanName] : []);
      if (!alwaysWhole(parsed.expression.root, resolverFor(others, ownId), cleanName ? [cleanName] : [])) {
        warnings.push('Esta fórmula pode dar decimais. Use arredonda, arredondaBaixo, cima, baixo ou banco para obter inteiros nas faixas.');
      }
    } catch (e) {
      if (e instanceof RollError) errors.push(e.message);
      else throw e;
    }
  } else {
    // Imports skip reference checks; the range is shown only when it does not need them
    try {
      possible = possibleRange(parsed.expression);
    } catch (e) {
      if (!(e instanceof RollError)) throw e;
    }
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

    const check = validateCustomRoll(name, formula, drafts, [], undefined, false);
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
