/**
 * Pretty Printer for Multi-modal Logic Formulas
 * Supports Unicode and ASCII output modes
 */

import {
  Formula,
  FormulaKind,
  ModalityIndex,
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

export type PrintMode = 'unicode' | 'ascii' | 'latex';

export interface PrintOptions {
  mode: PrintMode;
  parenthesize: boolean;
  modalityPrefix?: string; // e.g., "K" for □_K
}

const DEFAULT_OPTIONS: PrintOptions = {
  mode: 'unicode',
  parenthesize: true,
};

const PRECEDENCE: Record<FormulaKind, number> = {
  [FormulaKind.Variable]: 100,
  [FormulaKind.Nominal]: 100,
  [FormulaKind.True]: 100,
  [FormulaKind.False]: 100,
  [FormulaKind.Not]: 90,
  [FormulaKind.Box]: 90,
  [FormulaKind.Diamond]: 90,
  [FormulaKind.At]: 90,
  [FormulaKind.Downarrow]: 90,
  [FormulaKind.And]: 80,
  [FormulaKind.Or]: 70,
  [FormulaKind.Imp]: 60,
  [FormulaKind.Iff]: 50,
};

const UNICODE_SYMBOLS: Record<string, string> = {
  not: '¬',
  and: '∧',
  or: '∨',
  imp: '→',
  iff: '↔',
  box: '□',
  diamond: '◇',
  at: '@',
  downarrow: '↓',
  true: '⊤',
  false: '⊥',
};

const ASCII_SYMBOLS: Record<string, string> = {
  not: '~',
  and: '&',
  or: '|',
  imp: '->',
  iff: '<->',
  box: '[]',
  diamond: '<>',
  at: '@',
  downarrow: '↓',
  true: 'T',
  false: 'F',
};

const LATEX_SYMBOLS: Record<string, string> = {
  not: '\\neg ',
  and: '\\land ',
  or: '\\lor ',
  imp: '\\to ',
  iff: '\\leftrightarrow ',
  box: '\\Box',
  diamond: '\\Diamond',
  at: '@',
  downarrow: '\\downarrow ',
  true: '\\top',
  false: '\\bot',
};

function getSymbols(mode: PrintMode): Record<string, string> {
  switch (mode) {
    case 'ascii':
      return ASCII_SYMBOLS;
    case 'latex':
      return LATEX_SYMBOLS;
    default:
      return UNICODE_SYMBOLS;
  }
}

function formatModality(mode: PrintMode, index: ModalityIndex, prefix?: string): string {
  const sym = getSymbols(mode);
  const idx = index > 1 ? (mode === 'latex' ? `_{${index}}` : `_${index}`) : '';

  if (mode === 'latex') {
    return prefix ? `${sym.box}_{${prefix}${idx}}` : `${sym.box}${idx}`;
  }
  return prefix ? `${sym.box}${prefix}${idx}` : `${sym.box}${idx}`;
}

function formatModalityDiamond(mode: PrintMode, index: ModalityIndex, prefix?: string): string {
  const sym = getSymbols(mode);
  const idx = index > 1 ? (mode === 'latex' ? `_{${index}}` : `_${index}`) : '';

  if (mode === 'latex') {
    return prefix ? `${sym.diamond}_{${prefix}${idx}}` : `${sym.diamond}${idx}`;
  }
  return prefix ? `${sym.diamond}${prefix}${idx}` : `${sym.diamond}${idx}`;
}

function needsParens(childPrec: number, parentPrec: number, isRightAssoc: boolean = false): boolean {
  if (childPrec > parentPrec) return false;
  if (childPrec < parentPrec) return true;
  // Same precedence - right associative doesn't need parens on right
  return !isRightAssoc;
}

export function prettyPrint(formula: Formula, options: Partial<PrintOptions> = {}): string {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const symbols = getSymbols(opts.mode);

  function print(f: Formula, parentPrec: number = 0, isRight: boolean = false): string {
    const myPrec = PRECEDENCE[f.kind];
    const needsParen = opts.parenthesize && needsParens(myPrec, parentPrec, isRight);
    const open = needsParen ? (opts.mode === 'latex' ? '\\(' : '(') : '';
    const close = needsParen ? (opts.mode === 'latex' ? '\\)' : ')') : '';

    let result: string;

    switch (f.kind) {
      case FormulaKind.Variable:
        result = f.name;
        break;
      case FormulaKind.Nominal:
        result = f.name;
        break;
      case FormulaKind.True:
        result = symbols.true;
        break;
      case FormulaKind.False:
        result = symbols.false;
        break;
      case FormulaKind.Not: {
        const op = print(f.operand, myPrec);
        const sym = symbols.not;
        if (opts.mode === 'latex') {
          result = `${sym}${op}`;
        } else {
          result = `${sym}${op}`;
        }
        break;
      }
      case FormulaKind.And: {
        const left = print(f.left, myPrec);
        const right = print(f.right, myPrec, true);
        const sym = opts.mode === 'latex' ? ` ${symbols.and} ` : ` ${symbols.and} `;
        result = `${left}${sym}${right}`;
        break;
      }
      case FormulaKind.Or: {
        const left = print(f.left, myPrec);
        const right = print(f.right, myPrec, true);
        const sym = opts.mode === 'latex' ? ` ${symbols.or} ` : ` ${symbols.or} `;
        result = `${left}${sym}${right}`;
        break;
      }
      case FormulaKind.Imp: {
        const left = print(f.left, myPrec);
        const right = print(f.right, myPrec, true);
        const sym = opts.mode === 'latex' ? ` ${symbols.imp} ` : ` ${symbols.imp} `;
        result = `${left}${sym}${right}`;
        break;
      }
      case FormulaKind.Iff: {
        const left = print(f.left, myPrec);
        const right = print(f.right, myPrec, true);
        const sym = opts.mode === 'latex' ? ` ${symbols.iff} ` : ` ${symbols.iff} `;
        result = `${left}${sym}${right}`;
        break;
      }
      case FormulaKind.Box: {
        const mod = formatModality(opts.mode, f.modality, opts.modalityPrefix);
        const op = print(f.operand, myPrec);
        if (opts.mode === 'latex') {
          result = `${mod}${op}`;
        } else {
          result = `${mod}${op}`;
        }
        break;
      }
      case FormulaKind.Diamond: {
        const mod = formatModalityDiamond(opts.mode, f.modality, opts.modalityPrefix);
        const op = print(f.operand, myPrec);
        if (opts.mode === 'latex') {
          result = `${mod}${op}`;
        } else {
          result = `${mod}${op}`;
        }
        break;
      }
      case FormulaKind.At: {
        const sym = symbols.at;
        const nom = f.nominal.name;
        const op = print(f.operand, myPrec);
        result = `${sym}${nom}${opts.mode === 'latex' ? ' ' : ''}${op}`;
        break;
      }
      case FormulaKind.Downarrow: {
        const sym = symbols.downarrow;
        const op = print(f.operand, myPrec);
        result = `${sym}${f.variable}.${op}`;
        break;
      }
    }

    return `${open}${result}${close}`;
  }

  return print(formula);
}

export function toUnicode(formula: Formula, options?: Partial<PrintOptions>): string {
  return prettyPrint(formula, { ...options, mode: 'unicode' });
}

export function toAscii(formula: Formula, options?: Partial<PrintOptions>): string {
  return prettyPrint(formula, { ...options, mode: 'ascii' });
}

export function toLatex(formula: Formula, options?: Partial<PrintOptions>): string {
  return prettyPrint(formula, { ...options, mode: 'latex' });
}

export function toString(formula: Formula): string {
  return toUnicode(formula);
}