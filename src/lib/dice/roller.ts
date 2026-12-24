// ============================================
// DICE ROLLER
// ============================================

import type { DiceExpression, DiceNode, DieKind, ExprNode, KeepMode } from './parser';

/** Returns a number in [0, 1). Injected so tests can be deterministic. */
export type RandomSource = () => number;

export interface RolledDie {
  /** Face value: 1..sides for standard, 1..100 for percentile, 11..66 for d66 */
  value: number;
  /** Physical dice for percentile (tens, units; 0-9) and d66 (tens, units; 1-6) */
  parts?: [number, number];
  /** Not counted in the total (dropped by keep/drop) */
  dropped: boolean;
}

export interface RolledDiceNode {
  kind: 'dice';
  count: number;
  sides: number;
  dieKind: DieKind;
  keep: { mode: KeepMode; n: number } | null;
  dice: RolledDie[];
  /** Sum of the kept dice */
  subtotal: number;
  value: number;
}

export interface RolledConstNode {
  kind: 'const';
  value: number;
}

export interface RolledNegNode {
  kind: 'neg';
  operand: RolledNode;
  value: number;
}

export interface RolledBinaryNode {
  kind: 'binary';
  op: '+' | '-' | '*';
  left: RolledNode;
  right: RolledNode;
  value: number;
}

export type RolledNode = RolledDiceNode | RolledConstNode | RolledNegNode | RolledBinaryNode;

export interface RollResult {
  source: string;
  total: number;
  root: RolledNode;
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
function applyKeep(dice: RolledDie[], keep: DiceNode['keep']): void {
  if (!keep) return;
  const order = dice
    .map((die, index) => ({ die, index }))
    .sort((a, b) => a.die.value - b.die.value);

  // kh/dl keep the highest; kl/dh keep the lowest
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

function applyOp(op: '+' | '-' | '*', a: number, b: number): number {
  if (op === '+') return a + b;
  if (op === '-') return a - b;
  return a * b;
}

function evaluate(node: ExprNode, random: RandomSource): RolledNode {
  switch (node.kind) {
    case 'const':
      return { kind: 'const', value: node.value };

    case 'neg': {
      const operand = evaluate(node.operand, random);
      return { kind: 'neg', operand, value: -operand.value };
    }

    case 'binary': {
      const left = evaluate(node.left, random);
      const right = evaluate(node.right, random);
      return { kind: 'binary', op: node.op, left, right, value: applyOp(node.op, left.value, right.value) };
    }

    case 'dice': {
      const dice: RolledDie[] = [];
      for (let i = 0; i < node.count; i++) {
        dice.push(rollOne(node.dieKind, node.sides, random));
      }
      applyKeep(dice, node.keep);
      const subtotal = dice.reduce((sum, die) => (die.dropped ? sum : sum + die.value), 0);
      return {
        kind: 'dice',
        count: node.count,
        sides: node.sides,
        dieKind: node.dieKind,
        keep: node.keep,
        dice,
        subtotal,
        value: subtotal,
      };
    }
  }
}

/** Roll a parsed expression. Pass a fixed `random` in tests. */
export function rollExpression(expression: DiceExpression, random: RandomSource = Math.random): RollResult {
  const root = evaluate(expression.root, random);
  return { source: expression.source, total: root.value, root };
}

/** All rolled dice nodes, left to right (for showing the dice faces) */
export function collectDiceNodes(node: RolledNode): RolledDiceNode[] {
  switch (node.kind) {
    case 'dice': return [node];
    case 'const': return [];
    case 'neg': return collectDiceNodes(node.operand);
    case 'binary': return [...collectDiceNodes(node.left), ...collectDiceNodes(node.right)];
  }
}
