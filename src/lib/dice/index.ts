// Dice formulas: parse, roll, format
import { parseDice, type ParseResult } from './parser';
import { rollExpression, type RandomSource, type RollResult } from './roller';

export * from './parser';
export * from './roller';
export * from './format';
export * from './custom';

export type RollFormulaResult =
  | { ok: true; result: RollResult }
  | { ok: false; error: string };

/** Parse and roll a formula typed by the user. Never throws. */
export function rollFormula(formula: string, random?: RandomSource): RollFormulaResult {
  const parsed: ParseResult = parseDice(formula);
  if (!parsed.ok) return parsed;
  return { ok: true, result: rollExpression(parsed.expression, random) };
}
