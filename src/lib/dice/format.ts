// ============================================
// DICE RESULT FORMATTING
// ============================================

import type { RollResult, RolledNode } from './roller';

/** Precedence: + and - = 1, * = 2, everything else binds tightest */
function precedence(node: RolledNode): number {
  if (node.kind === 'binary') return node.op === '*' ? 2 : 1;
  return 3;
}

/**
 * Show the calculation with the dice results in place:
 * 2d6*10+1d20 with 2d6=[2,4] and 1d20=4 reads "(2+4)*10+4".
 * Dropped dice are left out. A dice group is shown in parentheses when it has more than one kept die.
 */
function render(node: RolledNode): string {
  switch (node.kind) {
    case 'const':
      return String(node.value);

    case 'dice': {
      const kept = node.dice.filter(d => !d.dropped).map(d => String(d.value));
      return kept.length > 1 ? `(${kept.join('+')})` : kept[0] ?? '0';
    }

    case 'neg': {
      const inner = render(node.operand);
      return precedence(node.operand) < 3 ? `-(${inner})` : `-${inner}`;
    }

    case 'binary': {
      const own = precedence(node);
      const wrap = (child: RolledNode, isRight: boolean): string => {
        const text = render(child);
        const childPrec = precedence(child);
        // "a-(b+c)" needs the parentheses; a+(b+c) and a*(b*c) do not change the result
        const needs = childPrec < own || (isRight && childPrec === own && node.op === '-');
        return needs ? `(${text})` : text;
      };
      return `${wrap(node.left, false)}${node.op}${wrap(node.right, true)}`;
    }
  }
}

/** One-line explanation, e.g. "2*10+4 = 24" */
export function formatRollBreakdown(result: RollResult): string {
  return `${render(result.root)} = ${result.total}`;
}
