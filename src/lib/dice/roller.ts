// ============================================
// DICE ROLLER
// ============================================

import {
  parseDice,
  MAX_DICE,
  type BinaryOp,
  type DiceExpression,
  type DiceNode,
  type DieKind,
  type ExprNode,
  type FormulaResolver,
  type KeepMode,
  type RoundingFunction,
} from './parser';
import { applyRounding } from './rounding';

/** Returns a number in [0, 1). Injected so tests can be deterministic. */
export type RandomSource = () => number;

/** A roll that cannot be done (unknown saved roll, cycle, too many dice) */
export class RollError extends Error {}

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
  op: BinaryOp;
  left: RolledNode;
  right: RolledNode;
  value: number;
}

/** A rounding function applied to a rolled formula */
export interface RolledFuncNode {
  kind: 'func';
  name: RoundingFunction;
  operand: RolledNode;
  value: number;
}

/** A saved roll used in a formula: its own roll, counted as its total */
export interface RolledRefNode {
  kind: 'ref';
  name: string;
  operand: RolledNode;
  value: number;
}

export type RolledNode = RolledDiceNode | RolledConstNode | RolledNegNode | RolledBinaryNode | RolledRefNode | RolledFuncNode;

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

function applyOp(op: BinaryOp, a: number, b: number): number {
  if (op === '+') return a + b;
  if (op === '-') return a - b;
  if (op === '*') return a * b;
  if (b === 0) throw new RollError('Divisão por zero.');
  return a / b;
}

interface RollContext {
  random: RandomSource;
  resolve?: FormulaResolver;
  /** Saved rolls being rolled now, to catch cycles */
  stack: string[];
  /** Dice rolled so far in this formula, shared by saved rolls it uses */
  budget: { dice: number };
}

function evaluate(node: ExprNode, ctx: RollContext): RolledNode {
  switch (node.kind) {
    case 'const':
      return { kind: 'const', value: node.value };

    case 'neg': {
      const operand = evaluate(node.operand, ctx);
      return { kind: 'neg', operand, value: -operand.value };
    }

    case 'binary': {
      const left = evaluate(node.left, ctx);
      const right = evaluate(node.right, ctx);
      return { kind: 'binary', op: node.op, left, right, value: applyOp(node.op, left.value, right.value) };
    }

    case 'dice': {
      ctx.budget.dice += node.count;
      if (ctx.budget.dice > MAX_DICE) throw new RollError(`No máximo ${MAX_DICE} dados por rolagem.`);
      const dice: RolledDie[] = [];
      for (let i = 0; i < node.count; i++) {
        dice.push(rollOne(node.dieKind, node.sides, ctx.random));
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

    case 'func': {
      const operand = evaluate(node.operand, ctx);
      return { kind: 'func', name: node.name, operand, value: applyRounding(node.name, operand.value) };
    }

    case 'ref': {
      if (ctx.stack.includes(node.name)) {
        throw new RollError(`O dado {${node.name}} usa a si mesmo.`);
      }
      const formula = ctx.resolve?.(node.name);
      if (formula === undefined) {
        throw new RollError(`Dado {${node.name}} não existe neste mapa.`);
      }
      const parsed = parseDice(formula);
      if (!parsed.ok) throw new RollError(`Dado {${node.name}}: ${parsed.error}`);
      const operand = evaluate(parsed.expression.root, { ...ctx, stack: [...ctx.stack, node.name] });
      return { kind: 'ref', name: node.name, operand, value: operand.value };
    }
  }
}

/**
 * Roll a parsed expression. Pass a fixed `random` in tests.
 * Throws RollError when a saved roll is missing, cyclic or the dice are too many.
 */
export function rollExpression(
  expression: DiceExpression,
  random: RandomSource = Math.random,
  resolve?: FormulaResolver,
  ownName?: string
): RollResult {
  const root = evaluate(expression.root, {
    random,
    resolve,
    stack: ownName ? [ownName] : [],
    budget: { dice: 0 },
  });
  return { source: expression.source, total: root.value, root };
}

/** All rolled dice nodes, left to right (for showing the dice faces) */
export function collectDiceNodes(node: RolledNode): RolledDiceNode[] {
  switch (node.kind) {
    case 'dice': return [node];
    case 'const': return [];
    case 'neg': return collectDiceNodes(node.operand);
    case 'binary': return [...collectDiceNodes(node.left), ...collectDiceNodes(node.right)];
    case 'ref': return collectDiceNodes(node.operand);
    case 'func': return collectDiceNodes(node.operand);
  }
}
