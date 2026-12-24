// ============================================
// DICE ROLLER
// ============================================

import type { DiceExpression, DiceTerm, DieKind, KeepMode } from './parser';

/** Returns a number in [0, 1). Injected so tests can be deterministic. */
export type RandomSource = () => number;

export interface RolledDie {
  /** Face value: 1..sides for standard, 1..100 for percentile, 11..66 for d66 */
  value: number;
  /** Physical dice shown for percentile (tens, units; 0-9) and d66 (tens, units; 1-6) */
  parts?: [number, number];
  /** Not counted in the total (dropped by keep/drop) */
  dropped: boolean;
}

export interface RolledDiceTerm {
  kind: 'dice';
  sign: 1 | -1;
  count: number;
  sides: number;
  dieKind: DieKind;
  keep: { mode: KeepMode; n: number } | null;
  dice: RolledDie[];
  /** Sum of the kept dice, before the sign */
  subtotal: number;
}

export interface RolledConstTerm {
  kind: 'const';
  sign: 1 | -1;
  value: number;
}

export type RolledTerm = RolledDiceTerm | RolledConstTerm;

export interface RollResult {
  source: string;
  total: number;
  terms: RolledTerm[];
}

/** Roll one die with `sides` faces: 1..sides */
function rollFace(sides: number, random: RandomSource): number {
  return Math.floor(random() * sides) + 1;
}

/** d100 as two d10: tens 0-9 and units 0-9, where 00 + 0 is 100 */
function rollPercentile(random: RandomSource): RolledDie {
  const tens = rollFace(10, random) - 1;
  const units = rollFace(10, random) - 1;
  const value = tens * 10 + units === 0 ? 100 : tens * 10 + units;
  return { value, parts: [tens, units], dropped: false };
}

/** d66 as two d6: tens 1-6 and units 1-6 */
function rollD66(random: RandomSource): RolledDie {
  const tens = rollFace(6, random);
  const units = rollFace(6, random);
  return { value: tens * 10 + units, parts: [tens, units], dropped: false };
}

function rollOne(dieKind: DieKind, sides: number, random: RandomSource): RolledDie {
  if (dieKind === 'percentile') return rollPercentile(random);
  if (dieKind === 'd66') return rollD66(random);
  return { value: rollFace(sides, random), dropped: false };
}

/** Mark dice as kept or dropped according to keep/drop rules */
function applyKeep(dice: RolledDie[], keep: DiceTerm['keep']): void {
  if (!keep) return;
  const order = dice
    .map((die, index) => ({ die, index }))
    .sort((a, b) => a.die.value - b.die.value);

  // Lowest-first list of indices that the rule removes or keeps
  const keepsHigh = keep.mode === 'kh' || keep.mode === 'dl';
  const keepCount = keep.mode === 'kh' || keep.mode === 'kl' ? keep.n : dice.length - keep.n;

  const kept = new Set<number>();
  if (keepsHigh) {
    for (let i = order.length - 1; i >= 0 && kept.size < keepCount; i--) kept.add(order[i].index);
  } else {
    for (let i = 0; i < order.length && kept.size < keepCount; i++) kept.add(order[i].index);
  }
  dice.forEach((die, index) => {
    die.dropped = !kept.has(index);
  });
}

/** Roll a parsed expression. Pass a fixed `random` in tests. */
export function rollExpression(expression: DiceExpression, random: RandomSource = Math.random): RollResult {
  let total = 0;
  const terms: RolledTerm[] = expression.terms.map(term => {
    if (term.kind === 'const') {
      total += term.sign * term.value;
      return { kind: 'const', sign: term.sign, value: term.value };
    }

    const dice: RolledDie[] = [];
    for (let i = 0; i < term.count; i++) {
      dice.push(rollOne(term.dieKind, term.sides, random));
    }
    applyKeep(dice, term.keep);

    const subtotal = dice.reduce((sum, die) => (die.dropped ? sum : sum + die.value), 0);
    total += term.sign * subtotal;

    return {
      kind: 'dice',
      sign: term.sign,
      count: term.count,
      sides: term.sides,
      dieKind: term.dieKind,
      keep: term.keep,
      dice,
      subtotal,
    };
  });

  return { source: expression.source, total, terms };
}
