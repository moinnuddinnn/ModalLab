/**
 * Multi-modal Logic Formula AST
 * Supports □ᵢ, ◇ᵢ for i = 1..n modalities
 */

export type ModalityIndex = number & { readonly __brand: unique symbol };

export function modalityIndex(i: number): ModalityIndex {
  if (!Number.isInteger(i) || i < 1) {
    throw new Error(`Modality index must be positive integer, got ${i}`);
  }
  return i as ModalityIndex;
}

export const MODALITY_1 = modalityIndex(1);
export const MODALITY_2 = modalityIndex(2);
export const MODALITY_3 = modalityIndex(3);

let variableVocab = new Map<string, number>();
let nominalVocab = new Map<string, number>();
let nextId = 0;

export enum FormulaKind {
  Variable = 'Variable',
  Nominal = 'Nominal',
  True = 'True',
  False = 'False',
  Not = 'Not',
  And = 'And',
  Or = 'Or',
  Imp = 'Imp',
  Iff = 'Iff',
  Box = 'Box',
  Diamond = 'Diamond',
  At = 'At',
  Downarrow = 'Downarrow',
}

export interface FormulaBase {
  readonly kind: FormulaKind;
  readonly id: number;
}

export interface Variable extends FormulaBase {
  readonly kind: FormulaKind.Variable;
  readonly name: string; // p, q, r, p1, q2, etc.
}

export interface Nominal extends FormulaBase {
  readonly kind: FormulaKind.Nominal;
  readonly name: string; // i, j, k, i1, etc.
}

export interface True extends FormulaBase {
  readonly kind: FormulaKind.True;
}

export interface False extends FormulaBase {
  readonly kind: FormulaKind.False;
}

export interface Not extends FormulaBase {
  readonly kind: FormulaKind.Not;
  readonly operand: Formula;
}

export interface And extends FormulaBase {
  readonly kind: FormulaKind.And;
  readonly left: Formula;
  readonly right: Formula;
}

export interface Or extends FormulaBase {
  readonly kind: FormulaKind.Or;
  readonly left: Formula;
  readonly right: Formula;
}

export interface Imp extends FormulaBase {
  readonly kind: FormulaKind.Imp;
  readonly left: Formula;
  readonly right: Formula;
}

export interface Iff extends FormulaBase {
  readonly kind: FormulaKind.Iff;
  readonly left: Formula;
  readonly right: Formula;
}

export interface Box extends FormulaBase {
  readonly kind: FormulaKind.Box;
  readonly modality: ModalityIndex;
  readonly operand: Formula;
}

export interface Diamond extends FormulaBase {
  readonly kind: FormulaKind.Diamond;
  readonly modality: ModalityIndex;
  readonly operand: Formula;
}

export interface At extends FormulaBase {
  readonly kind: FormulaKind.At;
  readonly nominal: Nominal;
  readonly operand: Formula;
}

export interface Downarrow extends FormulaBase {
  readonly kind: FormulaKind.Downarrow;
  readonly variable: string;
  readonly operand: Formula;
}

export type Formula =
  | Variable
  | Nominal
  | True
  | False
  | Not
  | And
  | Or
  | Imp
  | Iff
  | Box
  | Diamond
  | At
  | Downarrow;

export function variable(name: string): Variable {
  let id = variableVocab.get(name);
  if (!id) {
    id = nextId++;
    variableVocab.set(name, id);
  }
  return { kind: FormulaKind.Variable, name, id };
}

export function nominal(name: string): Nominal {
  let id = nominalVocab.get(name);
  if (!id) {
    id = nextId++;
    nominalVocab.set(name, id);
  }
  return { kind: FormulaKind.Nominal, name, id };
}

export const TRUE: True = { kind: FormulaKind.True, id: nextId++ };
export const FALSE: False = { kind: FormulaKind.False, id: nextId++ };

export function not(operand: Formula): Not {
  return { kind: FormulaKind.Not, operand, id: nextId++ };
}

export function and(left: Formula, right: Formula): And {
  return { kind: FormulaKind.And, left, right, id: nextId++ };
}

export function or(left: Formula, right: Formula): Or {
  return { kind: FormulaKind.Or, left, right, id: nextId++ };
}

export function imp(left: Formula, right: Formula): Imp {
  return { kind: FormulaKind.Imp, left, right, id: nextId++ };
}

export function iff(left: Formula, right: Formula): Iff {
  return { kind: FormulaKind.Iff, left, right, id: nextId++ };
}

export function box(modality: ModalityIndex, operand: Formula): Box {
  return { kind: FormulaKind.Box, modality, operand, id: nextId++ };
}

export function diamond(modality: ModalityIndex, operand: Formula): Diamond {
  return { kind: FormulaKind.Diamond, modality, operand, id: nextId++ };
}

export function at(nominal: Nominal, operand: Formula): At {
  return { kind: FormulaKind.At, nominal, operand, id: nextId++ };
}

export function downarrow(variable: string, operand: Formula): Downarrow {
  return { kind: FormulaKind.Downarrow, variable, operand, id: nextId++ };
}

export function isVariable(f: Formula): f is Variable {
  return f.kind === FormulaKind.Variable;
}

export function isNominal(f: Formula): f is Nominal {
  return f.kind === FormulaKind.Nominal;
}

export function isTrue(f: Formula): f is True {
  return f.kind === FormulaKind.True;
}

export function isFalse(f: Formula): f is False {
  return f.kind === FormulaKind.False;
}

export function isNot(f: Formula): f is Not {
  return f.kind === FormulaKind.Not;
}

export function isAnd(f: Formula): f is And {
  return f.kind === FormulaKind.And;
}

export function isOr(f: Formula): f is Or {
  return f.kind === FormulaKind.Or;
}

export function isImp(f: Formula): f is Imp {
  return f.kind === FormulaKind.Imp;
}

export function isIff(f: Formula): f is Iff {
  return f.kind === FormulaKind.Iff;
}

export function isBox(f: Formula): f is Box {
  return f.kind === FormulaKind.Box;
}

export function isDiamond(f: Formula): f is Diamond {
  return f.kind === FormulaKind.Diamond;
}

export function isAt(f: Formula): f is At {
  return f.kind === FormulaKind.At;
}

export function isDownarrow(f: Formula): f is Downarrow {
  return f.kind === FormulaKind.Downarrow;
}

export function isModal(f: Formula): f is Box | Diamond {
  return f.kind === FormulaKind.Box || f.kind === FormulaKind.Diamond;
}

export function isPropositional(f: Formula): boolean {
  return (
    isVariable(f) ||
    isNominal(f) ||
    isTrue(f) ||
    isFalse(f) ||
    isNot(f) ||
    isAnd(f) ||
    isOr(f) ||
    isImp(f) ||
    isIff(f)
  );
}


export function getModalities(formula: Formula): Set<ModalityIndex> {
  const modalities = new Set<ModalityIndex>();

  function collect(f: Formula) {
    if (isBox(f) || isDiamond(f)) {
      modalities.add(f.modality);
    }
    if (isNot(f)) {
      collect(f.operand);
    } else if (isAnd(f) || isOr(f) || isImp(f) || isIff(f)) {
      collect(f.left);
      collect(f.right);
    } else if (isAt(f)) {
      collect(f.operand);
    } else if (isDownarrow(f)) {
      collect(f.operand);
    }
  }

  collect(formula);
  return modalities;
}

export function getVariables(formula: Formula): Set<string> {
  const vars = new Set<string>();

  function collect(f: Formula) {
    if (isVariable(f) || isNominal(f)) {
      vars.add(f.name);
    } else if (isNot(f)) {
      collect(f.operand);
    } else if (isAnd(f) || isOr(f) || isImp(f) || isIff(f)) {
      collect(f.left);
      collect(f.right);
    } else if (isBox(f) || isDiamond(f)) {
      collect(f.operand);
    } else if (isAt(f)) {
      collect(f.operand);
    } else if (isDownarrow(f)) {
      collect(f.operand);
    }
  }

  collect(formula);
  return vars;
}

export function getNominals(formula: Formula): Set<string> {
  const noms = new Set<string>();

  function collect(f: Formula) {
    if (isNominal(f)) {
      noms.add(f.name);
    } else if (isNot(f)) {
      collect(f.operand);
    } else if (isAnd(f) || isOr(f) || isImp(f) || isIff(f)) {
      collect(f.left);
      collect(f.right);
    } else if (isBox(f) || isDiamond(f)) {
      collect(f.operand);
    } else if (isAt(f)) {
      collect(f.operand);
    } else if (isDownarrow(f)) {
      collect(f.operand);
    }
  }

  collect(formula);
  return noms;
}

export function formulaEquals(a: Formula, b: Formula): boolean {
  if (a.kind !== b.kind) return false;

  function isVar(f: Formula): f is Formula & { name: string } {
    return isVariable(f);
  }
  function isNom(f: Formula): f is Formula & { name: string } {
    return isNominal(f);
  }
  function isNotF(f: Formula): f is Formula & { operand: Formula } {
    return isNot(f);
  }
  function isAndF(f: Formula): f is Formula & { left: Formula; right: Formula } {
    return isAnd(f);
  }
  function isOrF(f: Formula): f is Formula & { left: Formula; right: Formula } {
    return isOr(f);
  }
  function isImpF(f: Formula): f is Formula & { left: Formula; right: Formula } {
    return isImp(f);
  }
  function isIffF(f: Formula): f is Formula & { left: Formula; right: Formula } {
    return isIff(f);
  }
  function isBoxF(f: Formula): f is Formula & { modality: ModalityIndex; operand: Formula } {
    return isBox(f);
  }
  function isDiamondF(f: Formula): f is Formula & { modality: ModalityIndex; operand: Formula } {
    return isDiamond(f);
  }
  function isAtF(f: Formula): f is Formula & { nominal: { name: string }; operand: Formula } {
    return isAt(f);
  }
  function isDownarrowF(f: Formula): f is Formula & { variable: string; operand: Formula } {
    return isDownarrow(f);
  }

  switch (a.kind) {
    case FormulaKind.Variable:
    case FormulaKind.Nominal:
      return isVar(a) && isVar(b) && a.name === b.name;
    case FormulaKind.True:
    case FormulaKind.False:
      return true;
    case FormulaKind.Not:
      return isNotF(a) && isNotF(b) && formulaEquals(a.operand, b.operand);
    case FormulaKind.And:
    case FormulaKind.Or:
    case FormulaKind.Imp:
    case FormulaKind.Iff:
      return isAndF(a) && isAndF(b) && formulaEquals(a.left, b.left) && formulaEquals(a.right, b.right);
    case FormulaKind.Box:
    case FormulaKind.Diamond:
      return isBoxF(a) && isBoxF(b) && a.modality === b.modality && formulaEquals(a.operand, b.operand);
    case FormulaKind.At:
      return isAtF(a) && isAtF(b) && a.nominal.name === b.nominal.name && formulaEquals(a.operand, b.operand);
    case FormulaKind.Downarrow:
      return isDownarrowF(a) && isDownarrowF(b) && a.variable === b.variable && formulaEquals(a.operand, b.operand);
  }
}

export function substitute(formula: Formula, varName: string, replacement: Formula): Formula {
  function subst(f: Formula): Formula {
    if (isVariable(f) && f.name === varName) {
      return replacement;
    }
    if (isNominal(f) && f.name === varName) {
      return replacement;
    }
    if (isNot(f)) return subst(f.operand);
    if (isAnd(f)) return and(subst(f.left), subst(f.right));
    if (isOr(f)) return or(subst(f.left), subst(f.right));
    if (isImp(f)) return imp(subst(f.left), subst(f.right));
    if (isIff(f)) return iff(subst(f.left), subst(f.right));
    if (isBox(f)) return box(f.modality, subst(f.operand));
    if (isDiamond(f)) return diamond(f.modality, subst(f.operand));
    if (isAt(f)) return at(f.nominal, subst(f.operand));
    if (isDownarrow(f)) return downarrow(f.variable, subst(f.operand));
    return f;
  }

  return subst(formula);
}

export function nnf(formula: Formula): Formula {
  function pushNeg(f: Formula, negated: boolean): Formula {
    if (negated) {
      if (isTrue(f)) return FALSE;
      if (isFalse(f)) return TRUE;
      if (isNot(f)) return pushNeg(f.operand, false);
      if (isAnd(f)) return or(pushNeg(f.left, true), pushNeg(f.right, true));
      if (isOr(f)) return and(pushNeg(f.left, true), pushNeg(f.right, true));
      if (isImp(f)) return or(pushNeg(f.left, true), pushNeg(f.right, true));
      if (isIff(f)) {
        return or(
          and(pushNeg(f.left, false), pushNeg(f.right, true)),
          and(pushNeg(f.left, true), pushNeg(f.right, false))
        );
      }
      if (isBox(f)) return diamond(f.modality, pushNeg(f.operand, true));
      if (isDiamond(f)) return box(f.modality, pushNeg(f.operand, true));
      if (isAt(f)) return at(f.nominal, pushNeg(f.operand, true));
      if (isDownarrow(f)) return downarrow(f.variable, pushNeg(f.operand, true));
      return not(f);
    }

    if (isNot(f)) return pushNeg(f.operand, true);
    if (isAnd(f)) return and(pushNeg(f.left, false), pushNeg(f.right, false));
    if (isOr(f)) return or(pushNeg(f.left, false), pushNeg(f.right, false));
    if (isImp(f)) return or(pushNeg(f.left, true), pushNeg(f.right, false));
    if (isIff(f)) {
      return or(
        and(pushNeg(f.left, false), pushNeg(f.right, false)),
        and(pushNeg(f.left, true), pushNeg(f.right, true))
      );
    }
    if (isBox(f)) return box(f.modality, pushNeg(f.operand, false));
    if (isDiamond(f)) return diamond(f.modality, pushNeg(f.operand, false));
    if (isAt(f)) return at(f.nominal, pushNeg(f.operand, false));
    if (isDownarrow(f)) return downarrow(f.variable, pushNeg(f.operand, false));
    return f;
  }

  return pushNeg(formula, false);
}

export function simplify(formula: Formula): Formula {
  function simp(f: Formula): Formula {
    if (isNot(f)) {
      const op = simp(f.operand);
      if (isTrue(op)) return FALSE;
      if (isFalse(op)) return TRUE;
      if (isNot(op)) return simp(op.operand);
      return not(op);
    }
    if (isAnd(f)) {
      const l = simp(f.left);
      const r = simp(f.right);
      if (isFalse(l) || isFalse(r)) return FALSE;
      if (isTrue(l)) return r;
      if (isTrue(r)) return l;
      return and(l, r);
    }
    if (isOr(f)) {
      const l = simp(f.left);
      const r = simp(f.right);
      if (isTrue(l) || isTrue(r)) return TRUE;
      if (isFalse(l)) return r;
      if (isFalse(r)) return l;
      return or(l, r);
    }
    if (isImp(f)) {
      const l = simp(f.left);
      const r = simp(f.right);
      if (isTrue(l)) return r;
      if (isFalse(l)) return TRUE;
      if (isTrue(r)) return TRUE;
      if (isFalse(r)) return not(l);
      return imp(l, r);
    }
    if (isIff(f)) {
      const l = simp(f.left);
      const r = simp(f.right);
      if (formulaEquals(l, r)) return TRUE;
      if (isTrue(l)) return r;
      if (isFalse(l)) return not(r);
      if (isTrue(r)) return l;
      if (isFalse(r)) return not(l);
      return iff(l, r);
    }
    if (isBox(f)) return box(f.modality, simp(f.operand));
    if (isDiamond(f)) return diamond(f.modality, simp(f.operand));
    if (isAt(f)) return at(f.nominal, simp(f.operand));
    if (isDownarrow(f)) return downarrow(f.variable, simp(f.operand));
    return f;
  }

  return simp(formula);
}