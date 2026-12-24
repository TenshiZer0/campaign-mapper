// Dice formulas: parse, roll, format
import { parseDice, type FormulaResolver, type ParseResult } from './parser';
import { rollExpression, RollError, type RandomSource, type RollResult } from './roller';

export * from './parser';
export * from './roller';
export * from './format';
export * from './custom';
export * from './rounding';

export type RollFormulaResult =
  | { ok: true; result: RollResult }
  | { ok: false; error: string };

/**
 * Parse and roll a formula typed by the user. Never throws.
 * resolve: finds saved rolls by name for {references}; ownName: the roll being rolled, if any.
 */
export function rollFormula(
  formula: string,
  random?: RandomSource,
  resolve?: FormulaResolver,
  ownName?: string
): RollFormulaResult {
  const parsed: ParseResult = parseDice(formula);
  if (!parsed.ok) return parsed;
  try {
    return { ok: true, result: rollExpression(parsed.expression, random, resolve, ownName) };
  } catch (e) {
    if (e instanceof RollError) return { ok: false, error: e.message };
    throw e;
  }
}
