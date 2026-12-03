/**
 * Pratt Parser for Multi-modal Logic Formulas
 * Supports: □ᵢ, ◇ᵢ, @i, ↓x, propositional connectives
 */

import {
  Formula,
  FormulaKind,
  ModalityIndex,
  modalityIndex,
  variable,
  nominal,
  TRUE,
  FALSE,
  not,
  and,
  or,
  imp,
  iff,
  box,
  diamond,
  at,
  downarrow,
  isVariable,
  isNominal,
  isTrue,
  isFalse,
  isNot,
  isAnd,
  isOr,
  isImp,
  isIff,
  isBox,
  isDiamond,
  isAt,
  isDownarrow,
} from './Formula.js';

export interface Token {
  readonly type: TokenType;
  readonly value: string;
  readonly position: number;
}

export const enum TokenType {
  EOF = 'EOF',
  // Propositional
  Variable = 'Variable', // p, q, r, p1, q2
  Nominal = 'Nominal', // i, j, k, i1
  True = 'True', // ⊤, T, true
  False = 'False', // ⊥, F, false
  // Connectives
  Not = 'Not', // ¬, ~, !
  And = 'And', // ∧, &, &&
  Or = 'Or', // ∨, |, ||
  Imp = 'Imp', // →, ->
  Iff = 'Iff', // ↔, <->
  // Modalities
  Box = 'Box', // □, []
  Diamond = 'Diamond', // ◇, <>
  // Hybrid
  At = 'At', // @
  Downarrow = 'Downarrow', // ↓
  // Punctuation
  LParen = 'LParen', // (
  RParen = 'RParen', // )
  LBracket = 'LBracket', // [
  RBracket = 'RBracket', // ]
  Comma = 'Comma', // ,
  Dot = 'Dot', // .
  // Modality index
  Number = 'Number',
}

const KEYWORDS: Record<string, TokenType> = {
  'true': TokenType.True,
  'false': TokenType.False,
  'T': TokenType.True,
  'F': TokenType.False,
  '⊤': TokenType.True,
  '⊥': TokenType.False,
};

const SINGLE_CHAR_TOKENS: Record<string, TokenType> = {
  '(': TokenType.LParen,
  ')': TokenType.RParen,
  '[': TokenType.LBracket,
  ']': TokenType.RBracket,
  ',': TokenType.Comma,
  '.': TokenType.Dot,
  '~': TokenType.Not,
  '!': TokenType.Not,
  '¬': TokenType.Not,
  '@': TokenType.At,
  '↓': TokenType.Downarrow,
};

function isIdentStart(ch: string): boolean {
  return /[a-zA-Z_]/.test(ch);
}

function isIdentPart(ch: string): boolean {
  return /[a-zA-Z0-9_]/.test(ch);
}

function isDigit(ch: string): boolean {
  return /[0-9]/.test(ch);
}

export class Lexer {
  private input: string;
  private position: number = 0;
  private tokens: Token[] = [];

  constructor(input: string) {
    this.input = input;
  }

  tokenize(): Token[] {
    this.tokens = [];
    this.position = 0;

    while (this.position < this.input.length) {
      this.skipWhitespace();
      if (this.position >= this.input.length) break;

      const start = this.position;
      const ch = this.input[this.position];

      // Multi-char operators first
      if (this.match('->') || this.match('→')) {
        this.addToken(TokenType.Imp);
        continue;
      }
      if (this.match('<->') || this.match('↔') || this.match('<=>')) {
        this.addToken(TokenType.Iff);
        continue;
      }
      if (this.match('&&') || this.match('∧')) {
        this.addToken(TokenType.And);
        continue;
      }
      if (this.match('||') || this.match('∨')) {
        this.addToken(TokenType.Or);
        continue;
      }
      if (this.match('[]') || this.match('□')) {
        this.addToken(TokenType.Box);
        continue;
      }
      if (this.match('<>') || this.match('◇')) {
        this.addToken(TokenType.Diamond);
        continue;
      }

      // Single char tokens
      if (ch in SINGLE_CHAR_TOKENS) {
        this.addToken(SINGLE_CHAR_TOKENS[ch]);
        this.position++;
        continue;
      }

      // Numbers (modality indices)
      if (isDigit(ch)) {
        this.scanNumber();
        continue;
      }

      // Identifiers (variables, nominals, keywords)
      if (isIdentStart(ch)) {
        this.scanIdentifier();
        continue;
      }

      throw new ParseError(`Unexpected character: '${ch}' at position ${this.position}`, this.position);
    }

    this.addToken(TokenType.EOF);
    return this.tokens;
  }

  private match(str: string): boolean {
    if (this.input.startsWith(str, this.position)) {
      this.position += str.length;
      return true;
    }
    return false;
  }

  private skipWhitespace(): void {
    while (this.position < this.input.length && /\s/.test(this.input[this.position])) {
      this.position++;
    }
  }

  private addToken(type: TokenType, value?: string): void {
    const len = value ? value.length : 0;
    this.tokens.push({
      type,
      value: value ?? this.input.slice(this.position - len, this.position),
      position: this.position - len,
    });
  }

  private scanNumber(): void {
    const start = this.position;
    while (this.position < this.input.length && isDigit(this.input[this.position])) {
      this.position++;
    }
    const value = this.input.slice(start, this.position);
    this.addToken(TokenType.Number, value);
  }

  private scanIdentifier(): void {
    const start = this.position;
    while (this.position < this.input.length && isIdentPart(this.input[this.position])) {
      this.position++;
    }
    const value = this.input.slice(start, this.position);

    if (value in KEYWORDS) {
      this.addToken(KEYWORDS[value], value);
    } else if (/^[a-z][a-z0-9_]*$/i.test(value)) {
      // Could be variable or nominal - determine by context in parser
      // For now, treat lowercase as variable, uppercase as nominal convention
      // Actually, let's use prefix: i, j, k for nominals
      if (/^[ijk][0-9]*$/.test(value)) {
        this.addToken(TokenType.Nominal, value);
      } else {
        this.addToken(TokenType.Variable, value);
      }
    } else {
      throw new ParseError(`Invalid identifier: ${value} at position ${start}`, start);
    }
  }
}

export class ParseError extends Error {
  constructor(
    message: string,
    public readonly position: number,
    public readonly token?: Token
  ) {
    super(message);
    this.name = 'ParseError';
  }
}

export class Parser {
  private tokens: Token[];
  private current: number = 0;
  private readonly precedence: Map<TokenType, number> = new Map([
    [TokenType.Iff, 10],
    [TokenType.Imp, 20],
    [TokenType.Or, 30],
    [TokenType.And, 40],
    [TokenType.Not, 50], // prefix
    [TokenType.Box, 60], // prefix
    [TokenType.Diamond, 60], // prefix
    [TokenType.At, 60], // prefix
    [TokenType.Downarrow, 60], // prefix
  ]);

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  parse(): Formula {
    const formula = this.parseExpression(0);
    this.expect(TokenType.EOF);
    return formula;
  }

  private parseExpression(minPrec: number): Formula {
    let left = this.parsePrefix();

    while (true) {
      const token = this.peek();
      const prec = this.precedence.get(token.type);

      if (prec === undefined || prec < minPrec) break;

      this.advance();

      if (token.type === TokenType.Imp || token.type === TokenType.Iff) {
        // Right-associative
        const right = this.parseExpression(prec + 1);
        left = token.type === TokenType.Imp ? imp(left, right) : iff(left, right);
      } else if (token.type === TokenType.Or || token.type === TokenType.And) {
        // Left-associative
        const right = this.parseExpression(prec + 1);
        left = token.type === TokenType.Or ? or(left, right) : and(left, right);
      } else {
        // Should not reach here for binary ops
        throw new ParseError(`Unexpected binary operator: ${token.type}`, token.position);
      }
    }

    return left;
  }

  private parsePrefix(): Formula {
    const token = this.peek();

    switch (token.type) {
      case TokenType.Not:
        this.advance();
        return not(this.parsePrefix());

      case TokenType.Box:
      case TokenType.Diamond: {
        const isBox = token.type === TokenType.Box;
        this.advance();
        const modality = this.parseModalityIndex();
        const operand = this.parsePrefix();
        return isBox ? box(modality, operand) : diamond(modality, operand);
      }

      case TokenType.At:
        this.advance();
        const nomToken = this.expect(TokenType.Nominal);
        const nom = nominal(nomToken.value);
        const atOperand = this.parsePrefix();
        return at(nom, atOperand);

      case TokenType.Downarrow:
        this.advance();
        const varToken = this.expect(TokenType.Variable);
        const downOperand = this.expect(TokenType.Dot);
        const body = this.parseExpression(0);
        return downarrow(varToken.value, body);

      default:
        return this.parsePrimary();
    }
  }

  private parsePrimary(): Formula {
    const token = this.peek();

    switch (token.type) {
      case TokenType.True:
        this.advance();
        return TRUE;
      case TokenType.False:
        this.advance();
        return FALSE;
      case TokenType.Variable:
        this.advance();
        return variable(token.value);
      case TokenType.Nominal:
        this.advance();
        return nominal(token.value);
      case TokenType.LParen:
        this.advance();
        const expr = this.parseExpression(0);
        this.expect(TokenType.RParen);
        return expr;
      case TokenType.LBracket:
        // Allow [φ] as alternative to □φ
        this.advance();
        const boxExpr = this.parseExpression(0);
        this.expect(TokenType.RBracket);
        return box(MODALITY_1, boxExpr);
      default:
        throw new ParseError(`Unexpected token: ${token.type} at position ${token.position}`, token.position, token);
    }
  }

  private parseModalityIndex(): ModalityIndex {
    const token = this.peek();
    if (token.type === TokenType.Number) {
      this.advance();
      return modalityIndex(parseInt(token.value, 10));
    }
    // Default to modality 1 if no index specified
    return MODALITY_1;
  }

  private peek(): Token {
    return this.tokens[this.current];
  }

  private advance(): Token {
    return this.tokens[this.current++];
  }

  private expect(type: TokenType): Token {
    const token = this.peek();
    if (token.type !== type) {
      throw new ParseError(
        `Expected ${type}, got ${token.type} at position ${token.position}`,
        token.position,
        token
      );
    }
    return this.advance();
  }
}

export const MODALITY_1 = modalityIndex(1);

export function parse(input: string): Formula {
  const lexer = new Lexer(input);
  const tokens = lexer.tokenize();
  const parser = new Parser(tokens);
  return parser.parse();
}

export function parseSafe(input: string): { formula: Formula | null; error: ParseError | null } {
  try {
    return { formula: parse(input), error: null };
  } catch (e) {
    if (e instanceof ParseError) {
      return { formula: null, error: e };
    }
    throw e;
  }
}