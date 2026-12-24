// ============================================
// DICE FORMULA PARSER
// ============================================
// Grammar (case-insensitive, spaces ignored):
//   expression := term (('+' | '-') term)*
//   term       := dice | number
//   dice       := [count] 'd' (sides | '%') [keep]
//   keep       := ('kh' | 'kl' | 'dh' | 'dl') [n]     kh/kl keep highest/lowest n, dh/dl drop
// Examples: d20, 2d6+3, 2d20kh1, 4d6dl1, d%, 1d66, 1d20+1d4-2

export type KeepMode = 'kh' | 'kl' | 'dh' | 'dl';

/**
 * standard   - a plain die
 * percentile - d100 / d%, shown as two d10 (tens and units); 00 + 0 is 100
 * d66        - two d6 (tens and units), 11 to 66
 */
export type DieKind = 'standard' | 'percentile' | 'd66';

export interface DiceTerm {
  kind: 'dice';
  sign: 1 | -1;
  count: number;
  sides: number;
  dieKind: DieKind;
  keep: { mode: KeepMode; n: number } | null;
}

export interface ConstTerm {
  kind: 'const';
  sign: 1 | -1;
  value: number;
}

export type DiceTermNode = DiceTerm | ConstTerm;

export interface DiceExpression {
  source: string;
  terms: DiceTermNode[];
}

export type ParseResult =
  | { ok: true; expression: DiceExpression }
  | { ok: false; error: string };

/** Physical dice per roll: keeps a typo like 500d6 from freezing the page */
export const MAX_DICE = 100;
/** Largest die accepted */
export const MAX_SIDES = 1000;

const DICE_PATTERN = /^(\d*)d(\d+|%)(?:(kh|kl|dh|dl)(\d*))?$/;
const NUMBER_PATTERN = /^\d+$/;
const TERM_PATTERN = /([+-]?)([^+-]+)/g;

export function parseDice(input: string): ParseResult {
  const source = input.trim();
  const compact = source.toLowerCase().replace(/\s+/g, '');
  if (compact === '') {
    return { ok: false, error: 'Digite uma fórmula, por exemplo 2d6 ou 4d6kh3.' };
  }

  // Every character must belong to a term; anything else is a typo
  const leftover = compact.replace(TERM_PATTERN, '');
  if (leftover !== '') {
    return { ok: false, error: `Não entendi "${leftover}" na fórmula.` };
  }

  const terms: DiceTermNode[] = [];
  let totalDice = 0;

  for (const match of compact.matchAll(TERM_PATTERN)) {
    const sign: 1 | -1 = match[1] === '-' ? -1 : 1;
    const body = match[2];

    if (NUMBER_PATTERN.test(body)) {
      terms.push({ kind: 'const', sign, value: parseInt(body, 10) });
      continue;
    }

    const dice = body.match(DICE_PATTERN);
    if (!dice) {
      return { ok: false, error: `Termo inválido "${body}". Use algo como 2d6, d20 ou 2d20kh1.` };
    }

    const count = dice[1] === '' ? 1 : parseInt(dice[1], 10);
    const isPercent = dice[2] === '%';
    const sides = isPercent ? 100 : parseInt(dice[2], 10);
    const keepMode = (dice[3] as KeepMode | undefined) ?? null;
    const keepN = keepMode ? (dice[4] === '' ? 1 : parseInt(dice[4], 10)) : 0;

    if (count < 1) {
      return { ok: false, error: 'A quantidade de dados precisa ser pelo menos 1.' };
    }
    if (sides < 2 || sides > MAX_SIDES) {
      return { ok: false, error: `Os dados precisam ter entre 2 e ${MAX_SIDES} lados.` };
    }
    const dieKind: DieKind = sides === 66
      ? 'd66'
      : sides === 100 ? 'percentile' : 'standard';

    if (dieKind === 'd66' && count !== 1) {
      return { ok: false, error: 'd66 rola um único par de dados. Use 1d66.' };
    }

    if (dieKind === 'd66' && keepMode) {
      return { ok: false, error: 'Modificadores de manter/descartar não se aplicam a d66.' };
    }
    if (keepMode && keepN < 1) {
      return { ok: false, error: 'Informe quantos dados manter ou descartar, por exemplo 2d20kh1.' };
    }
    if (keepMode && keepN > count) {
      return { ok: false, error: `Não dá para ${keepMode === 'kh' || keepMode === 'kl' ? 'manter' : 'descartar'} ${keepN} de ${count} dados.` };
    }

    totalDice += count;
    terms.push({
      kind: 'dice',
      sign,
      count,
      sides,
      dieKind,
      keep: keepMode ? { mode: keepMode, n: keepN } : null,
    });
  }

  if (totalDice > MAX_DICE) {
    return { ok: false, error: `No máximo ${MAX_DICE} dados por rolagem.` };
  }

  return { ok: true, expression: { source, terms } };
}
