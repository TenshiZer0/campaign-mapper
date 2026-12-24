// ============================================
// DICE FORMULA PARSER
// ============================================
// Grammar (case-insensitive; spaces only between operators, never inside a term),
// in order of precedence:
//   expression := term (('+' | '-') term)*
//   term       := unary (('*' | '/') unary)*
//   unary      := '-' unary | primary      (a sign never directly follows another operator)
//   primary    := number | dice | saved | rounding '(' expression ')' | '(' expression ')'
// Rounding functions: arredonda, arredondaBaixo, cima, baixo, banco
// (see ROUNDING_FUNCTIONS).
//   dice       := [count] 'd' (sides | '%') [keep]
//   keep       := ('kh' | 'kl' | 'dh' | 'dl') [n]   kh/kl keep highest/lowest n, dh/dl drop
// Saved rolls are used as {Name} and count as their total.
// Examples: d20, 2d6+3, 2d20kh1, 4d6dl1, d%, 1d66, 2d6*10+1d20, (1d6+1)*10-2, {Encontro}+1d6

export type KeepMode = 'kh' | 'kl' | 'dh' | 'dl';

/**
 * standard   - a plain die
 * percentile - d100 / d%; the roller shows it as two d10 (tens and units), 00 + 0 is 100
 * d66        - two d6 (tens and units), 11 to 66
 */
export type DieKind = 'standard' | 'percentile' | 'd66';

export interface DiceNode {
  kind: 'dice';
  count: number;
  sides: number;
  dieKind: DieKind;
  keep: { mode: KeepMode; n: number } | null;
}

export interface ConstNode {
  kind: 'const';
  value: number;
}

export interface NegNode {
  kind: 'neg';
  operand: ExprNode;
}

export type BinaryOp = '+' | '-' | '*' | '/';

/**
 * Rounding functions. Halves go away from zero (arredonda) or toward zero
 * (arredondaBaixo, the D&D convention); cima and baixo are always up or down;
 * banco rounds halves to the even number.
 */
export const ROUNDING_FUNCTIONS = ['arredonda', 'arredondabaixo', 'cima', 'baixo', 'banco'] as const;
export type RoundingFunction = (typeof ROUNDING_FUNCTIONS)[number];

export interface BinaryNode {
  kind: 'binary';
  op: BinaryOp;
  left: ExprNode;
  right: ExprNode;
}

/** A saved roll used by name, e.g. {Encontro na estrada} */
export interface RefNode {
  kind: 'ref';
  name: string;
}

/** A rounding function applied to a formula */
export interface FuncNode {
  kind: 'func';
  name: RoundingFunction;
  operand: ExprNode;
}

export type ExprNode = DiceNode | ConstNode | NegNode | BinaryNode | RefNode | FuncNode;

/** Formula text of a saved roll by name, or undefined when there is none */
export type FormulaResolver = (name: string) => string | undefined;

export interface DiceExpression {
  source: string;
  root: ExprNode;
  /** Physical dice in the whole formula */
  diceCount: number;
}

export type ParseResult =
  | { ok: true; expression: DiceExpression }
  | { ok: false; error: string };

/** Physical dice per roll: keeps a typo like 500d6 from freezing the page */
export const MAX_DICE = 100;
/** Largest die accepted */
export const MAX_SIDES = 1000;

// ---------- tokens ----------

type Token =
  | { type: 'dice'; count: string; sides: string; keepMode: KeepMode | null; keepN: string }
  | { type: 'num'; value: number }
  | { type: 'ref'; name: string }
  | { type: 'func'; name: RoundingFunction }
  | { type: 'op'; value: '+' | '-' | '*' | '/' | '(' | ')' };

const DICE_TOKEN = /^(\d*)d(\d+|%)(?:(kh|kl|dh|dl)(\d*))?/i;
const NUMBER_TOKEN = /^\d+/;

function tokenize(input: string): { ok: true; tokens: Token[] } | { ok: false; error: string } {
  const tokens: Token[] = [];
  let rest = input;
  while (rest.length > 0) {
    // Spaces only separate tokens; "2d6 3" stays two tokens and fails in the parser
    if (/^\s/.test(rest)) {
      rest = rest.replace(/^\s+/, '');
      continue;
    }
    if (rest[0] === '{') {
      const close = rest.indexOf('}');
      if (close < 0) return { ok: false, error: 'Falta fechar a chave em {nome do dado}.' };
      const name = rest.slice(1, close).trim();
      if (name === '' || name.includes('{')) {
        return { ok: false, error: 'Escreva o nome do dado entre chaves, por exemplo {Encontro}.' };
      }
      tokens.push({ type: 'ref', name });
      rest = rest.slice(close + 1);
      continue;
    }
    const dice = rest.match(DICE_TOKEN);
    if (dice) {
      tokens.push({
        type: 'dice',
        count: dice[1],
        sides: dice[2],
        keepMode: (dice[3]?.toLowerCase() as KeepMode | undefined) ?? null,
        keepN: dice[4] ?? '',
      });
      rest = rest.slice(dice[0].length);
      continue;
    }
    const number = rest.match(NUMBER_TOKEN);
    if (number) {
      tokens.push({ type: 'num', value: parseInt(number[0], 10) });
      rest = rest.slice(number[0].length);
      continue;
    }
    const word = rest.match(/^[a-z]+/i);
    if (word) {
      const name = word[0].toLowerCase();
      if (!(ROUNDING_FUNCTIONS as readonly string[]).includes(name)) {
        return { ok: false, error: `Não conheço a função "${word[0]}". Use arredonda, arredondaBaixo, cima, baixo ou banco.` };
      }
      tokens.push({ type: 'func', name: name as RoundingFunction });
      rest = rest.slice(word[0].length);
      continue;
    }
    const ch = rest[0];
    if ('+-*/()'.includes(ch)) {
      tokens.push({ type: 'op', value: ch as '+' | '-' | '*' | '/' | '(' | ')' });
      rest = rest.slice(1);
      continue;
    }
    return { ok: false, error: `Não entendi "${ch}" na fórmula.` };
  }
  return { ok: true, tokens };
}

// ---------- dice validation ----------

function buildDice(token: Extract<Token, { type: 'dice' }>): { ok: true; node: DiceNode } | { ok: false; error: string } {
  const count = token.count === '' ? 1 : parseInt(token.count, 10);
  const isPercent = token.sides === '%';
  const sides = isPercent ? 100 : parseInt(token.sides, 10);
  const keepN = token.keepMode ? (token.keepN === '' ? 1 : parseInt(token.keepN, 10)) : 0;

  if (count < 1) {
    return { ok: false, error: 'A quantidade de dados precisa ser pelo menos 1.' };
  }
  if (sides < 2 || sides > MAX_SIDES) {
    return { ok: false, error: `Os dados precisam ter entre 2 e ${MAX_SIDES} lados.` };
  }

  const dieKind: DieKind = sides === 66 ? 'd66' : sides === 100 ? 'percentile' : 'standard';
  if (dieKind === 'd66' && count !== 1) {
    return { ok: false, error: 'd66 rola um único par de dados. Use 1d66.' };
  }
  if (dieKind === 'd66' && token.keepMode) {
    return { ok: false, error: 'Modificadores de manter/descartar não se aplicam a d66.' };
  }
  if (token.keepMode && keepN < 1) {
    return { ok: false, error: 'Informe quantos dados manter ou descartar, por exemplo 2d20kh1.' };
  }
  if (token.keepMode && keepN > count) {
    const verb = token.keepMode === 'kh' || token.keepMode === 'kl' ? 'manter' : 'descartar';
    return { ok: false, error: `Não dá para ${verb} ${keepN} de ${count} dados.` };
  }

  return {
    ok: true,
    node: {
      kind: 'dice',
      count,
      sides,
      dieKind,
      keep: token.keepMode ? { mode: token.keepMode, n: keepN } : null,
    },
  };
}

// ---------- recursive descent ----------

class ParseError extends Error {}

function parseTokens(tokens: Token[]): ExprNode {
  let pos = 0;
  const peek = (): Token | undefined => tokens[pos];
  const isOp = (value: string): boolean => {
    const t = peek();
    return t !== undefined && t.type === 'op' && t.value === value;
  };

  const SIGN_ERROR = 'Sinal repetido ou mal posicionado. Para multiplicar por um negativo, use parênteses, como 2*(-1).';

  function expression(): ExprNode {
    let left = term(false);
    while (isOp('+') || isOp('-')) {
      const op = (tokens[pos++] as { value: '+' | '-' }).value;
      left = { kind: 'binary', op, left, right: term(true) };
    }
    return left;
  }

  /** afterOperator: the previous token was + - or *, so a sign here is an error */
  function term(afterOperator: boolean): ExprNode {
    let left = unary(afterOperator);
    while (isOp('*') || isOp('/')) {
      const op = (tokens[pos++] as { value: '*' | '/' }).value;
      left = { kind: 'binary', op, left, right: unary(true) };
    }
    return left;
  }

  function unary(afterOperator: boolean): ExprNode {
    if (isOp('-')) {
      if (afterOperator) throw new ParseError(SIGN_ERROR);
      pos++;
      return { kind: 'neg', operand: unary(true) };
    }
    return primary();
  }

  function primary(): ExprNode {
    const t = peek();
    if (!t) throw new ParseError('A fórmula terminou antes do esperado.');
    if (t.type === 'num') {
      pos++;
      return { kind: 'const', value: t.value };
    }
    if (t.type === 'ref') {
      pos++;
      return { kind: 'ref', name: t.name };
    }
    if (t.type === 'func') {
      pos++;
      if (!isOp('(')) throw new ParseError(`Escreva parênteses depois de ${t.name}, por exemplo ${t.name}(7/2).`);
      pos++;
      const operand = expression();
      if (!isOp(')')) throw new ParseError('Falta fechar um parêntese.');
      pos++;
      return { kind: 'func', name: t.name, operand };
    }
    if (t.type === 'dice') {
      pos++;
      const built = buildDice(t);
      if (!built.ok) throw new ParseError(built.error);
      return built.node;
    }
    if (t.value === '(') {
      pos++;
      const inner = expression();
      if (!isOp(')')) throw new ParseError('Falta fechar um parêntese.');
      pos++;
      return inner;
    }
    throw new ParseError('Esperava um número, um dado ou um parêntese.');
  }

  const root = expression();
  const rest = peek();
  if (rest) {
    if (rest.type === 'op' && rest.value === ')') throw new ParseError('Parêntese sobrando.');
    throw new ParseError('Falta um sinal (+, -, *) entre os termos.');
  }
  return root;
}

/** Count physical dice in the tree */
function countDice(node: ExprNode): number {
  switch (node.kind) {
    case 'dice': return node.count;
    case 'const': return 0;
    case 'neg': return countDice(node.operand);
    case 'binary': return countDice(node.left) + countDice(node.right);
    case 'func': return countDice(node.operand);
    // Dice inside a saved roll are counted when it is rolled
    case 'ref': return 0;
  }
}

export function parseDice(input: string): ParseResult {
  const source = input.trim();
  if (source === '') {
    return { ok: false, error: 'Digite uma fórmula, por exemplo 2d6 ou 4d6kh3.' };
  }

  const lexed = tokenize(source);
  if (!lexed.ok) return lexed;

  let root: ExprNode;
  try {
    root = parseTokens(lexed.tokens);
  } catch (e) {
    if (e instanceof ParseError) return { ok: false, error: e.message };
    throw e;
  }

  const diceCount = countDice(root);
  if (diceCount > MAX_DICE) {
    return { ok: false, error: `No máximo ${MAX_DICE} dados por rolagem.` };
  }
  return { ok: true, expression: { source, root, diceCount } };
}
