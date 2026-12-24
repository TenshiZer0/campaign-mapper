// ============================================
// DICE RESULT FORMATTING
// ============================================

import type { RollResult, RolledDiceTerm, RolledDie, RolledTerm } from './roller';

/** Face text: the value itself (d100 shows 1-100, d66 shows 11-66) */
export function formatDieValue(die: RolledDie): string {
  return String(die.value);
}

/** Dice as text, dropped ones in ~tildes~: "[6, ~3~]" */
export function formatTermDice(term: RolledDiceTerm): string {
  const faces = term.dice.map(die => {
    const text = formatDieValue(die);
    return die.dropped ? `~${text}~` : text;
  });
  return `[${faces.join(', ')}]`;
}

/** Short label for a term: "2d6kh1", "d%", "+3" */
export function formatTermLabel(term: RolledTerm): string {
  if (term.kind === 'const') return String(term.value);
  const sides = term.dieKind === 'percentile' ? '%' : String(term.sides);
  const count = term.count === 1 ? '' : String(term.count);
  const keep = term.keep ? `${term.keep.mode}${term.keep.n}` : '';
  return `${count}d${sides}${keep}`;
}

/** One-line explanation, e.g. "2d6kh1 [6, ~3~] = 6" */
export function formatRollBreakdown(result: RollResult): string {
  const parts = result.terms.map((term, index) => {
    const sign = term.sign === -1 ? '-' : index > 0 ? '+' : '';
    if (term.kind === 'const') return `${sign}${term.value}`;
    return `${sign}${formatTermLabel(term)} ${formatTermDice(term)}`;
  });
  return `${parts.join(' ')} = ${result.total}`;
}
