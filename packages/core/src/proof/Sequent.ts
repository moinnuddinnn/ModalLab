/**
 * Sequent Calculus G3Km for Multi-modal Logic
 *
 * Sequents: Γ ⇒ Δ where Γ, Δ are multisets of formulas
 * Multi-modal: □ᵢ, ◇ᵢ rules for each modality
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
} from '../syntax/Formula.js';

export type SequentFormula = { formula: Formula; label?: string };

export interface Sequent {
  readonly antecedent: SequentFormula[]; // Γ (left side)
  readonly succedent: SequentFormula[];  // Δ (right side)
}

export interface SequentNode {
  readonly sequent: Sequent;
  readonly rule: SequentRule;
  readonly children: SequentNode[];
  readonly closed: boolean;
  readonly axiom?: string;
}

export type SequentRule =
  | 'ID' | '⊤L' | '⊥R'
  | '¬L' | '¬R'
  | '∧L' | '∧R'
  | '∨L' | '∨R'
  | '→L' | '→R'
  | '↔L' | '↔R'
  | '□L' | '□R'
  | '◇L' | '◇R'
  | 'WL' | 'WR'  // Weakening
  | 'CL' | 'CR'  // Contraction
  | 'CUT'
  | 'CUTOFF' | 'STUCK';

export interface SequentProofState {
  readonly root: SequentNode;
  readonly closed: boolean;
  readonly proofHeight: number;
}

export const MODALITY_1 = 1 as ModalityIndex;

function createSequent(antecedent: SequentFormula[] = [], succedent: SequentFormula[] = []): Sequent {
  return { antecedent, succedent };
}

function addToAntecedent(seq: Sequent, f: Formula, label?: string): Sequent {
  return { ...seq, antecedent: [...seq.antecedent, { formula: f, label }] };
}

function addToSuccedent(seq: Sequent, f: Formula, label?: string): Sequent {
  return { ...seq, succedent: [...seq.succedent, { formula: f, label }] };
}

function removeFromAntecedent(seq: Sequent, index: number): Sequent {
  return { ...seq, antecedent: seq.antecedent.filter((_, i) => i !== index) };
}

function removeFromSuccedent(seq: Sequent, index: number): Sequent {
  return { ...seq, succedent: seq.succedent.filter((_, i) => i !== index) };
}

function isVariableF(f: Formula): f is Formula & { name: string } {
  return isVariable(f);
}

function isNominalF(f: Formula): f is Formula & { name: string } {
  return isNominal(f);
}

function formulaToString(f: Formula): string {
  if (isVariableF(f) || isNominalF(f)) {
    return f.name;
  }
  if (isTrue(f)) return '⊤';
  if (isFalse(f)) return '⊥';
  switch (f.kind) {
    case FormulaKind.Not: return `¬${formulaToString(f.operand)}`;
    case FormulaKind.And: return `(${formulaToString(f.left)} ∧ ${formulaToString(f.right)})`;
    case FormulaKind.Or: return `(${formulaToString(f.left)} ∨ ${formulaToString(f.right)})`;
    case FormulaKind.Imp: return `(${formulaToString(f.left)} → ${formulaToString(f.right)})`;
    case FormulaKind.Iff: return `(${formulaToString(f.left)} ↔ ${formulaToString(f.right)})`;
    case FormulaKind.Box: return `□${f.modality}${formulaToString(f.operand)}`;
    case FormulaKind.Diamond: return `◇${f.modality}${formulaToString(f.operand)}`;
  }
  return f.kind;
}

function sequentToString(seq: Sequent): string {
  const left = seq.antecedent.map(sf => sf.label ? `${sf.label}:${formulaToString(sf.formula)}` : formulaToString(sf.formula)).join(', ');
  const right = seq.succedent.map(sf => sf.label ? `${sf.label}:${formulaToString(sf.formula)}` : formulaToString(sf.formula)).join(', ');
  return `${left} ⇒ ${right}`;
}

function isAxiom(seq: Sequent): { axiom: boolean; reason?: string } {
  // Identity: φ ⇒ φ
  for (const left of seq.antecedent) {
    for (const right of seq.succedent) {
      if (formulaEquals(left.formula, right.formula)) {
        return { axiom: true, reason: `ID: ${formulaToString(left.formula)}` };
      }
    }
  }
  // ⊤L: ⊤, Γ ⇒ Δ
  if (seq.antecedent.some(sf => isTrue(sf.formula))) {
    return { axiom: true, reason: '⊤L' };
  }
  // ⊥R: Γ ⇒ Δ, ⊥
  if (seq.succedent.some(sf => isFalse(sf.formula))) {
    return { axiom: true, reason: '⊥R' };
  }
  return { axiom: false };
}

function formulaEquals(a: Formula, b: Formula): boolean {
  if (isVariableF(a) && isVariableF(b)) return a.name === b.name;
  if (isNominalF(a) && isNominalF(b)) return a.name === b.name;
  if (isTrue(a) && isTrue(b)) return true;
  if (isFalse(a) && isFalse(b)) return true;
  if (a.kind !== b.kind) return false;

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
  return false;
}

function findPrincipalFormula(seq: Sequent, side: 'left' | 'right'): { index: number; formula: Formula } | null {
  const formulas = side === 'left' ? seq.antecedent : seq.succedent;
  for (let i = formulas.length - 1; i >= 0; i--) {
    const f = formulas[i].formula;
    // Exclude true/false/variable/nominal from principal formula search
    if (!isTrue(f) && !isFalse(f) && !isVariableF(f) && !isNominalF(f)) {
      return { index: i, formula: f };
    }
  }
  return null;
}

function applyRules(seq: Sequent): { rule: SequentRule; premises: Sequent[] }[] {
  const results: { rule: SequentRule; premises: Sequent[] }[] = [];

  // Check axioms first
  const axiom = isAxiom(seq);
  if (axiom.axiom) {
    return [{ rule: 'ID', premises: [] }];
  }

  // Try left rules
  const leftPrincipal = findPrincipalFormula(seq, 'left');
  if (leftPrincipal) {
    const { index, formula } = leftPrincipal;

    if (isNot(formula)) {
      // ¬L: Γ, ¬φ ⇒ Δ  /  Γ ⇒ Δ, φ
      const premise = addToSuccedent(removeFromAntecedent(seq, index), formula.operand);
      results.push({ rule: '¬L', premises: [premise] });
    } else if (isAnd(formula)) {
      // ∧L: Γ, φ∧ψ ⇒ Δ  /  Γ, φ, ψ ⇒ Δ
      const premise = addToAntecedent(addToAntecedent(removeFromAntecedent(seq, index), formula.left), formula.right);
      results.push({ rule: '∧L', premises: [premise] });
    } else if (isOr(formula)) {
      // ∨L: Γ, φ∨ψ ⇒ Δ  /  Γ, φ ⇒ Δ    Γ, ψ ⇒ Δ
      const p1 = addToAntecedent(removeFromAntecedent(seq, index), formula.left);
      const p2 = addToAntecedent(removeFromAntecedent(seq, index), formula.right);
      results.push({ rule: '∨L', premises: [p1, p2] });
    } else if (isImp(formula)) {
      // →L: Γ, φ→ψ ⇒ Δ  /  Γ ⇒ Δ, φ    Γ, ψ ⇒ Δ
      const p1 = addToSuccedent(removeFromAntecedent(seq, index), formula.left);
      const p2 = addToAntecedent(removeFromAntecedent(seq, index), formula.right);
      results.push({ rule: '→L', premises: [p1, p2] });
    } else if (isIff(formula)) {
      // ↔L: Γ, φ↔ψ ⇒ Δ  /  Γ, φ, ψ ⇒ Δ    Γ ⇒ Δ, φ, ψ
      const p1 = addToAntecedent(addToAntecedent(removeFromAntecedent(seq, index), formula.left), formula.right);
      const p2 = addToSuccedent(addToSuccedent(removeFromAntecedent(seq, index), formula.left), formula.right);
      results.push({ rule: '↔L', premises: [p1, p2] });
    } else if (isBox(formula)) {
      // □L: Γ, □ᵢφ ⇒ Δ  /  Γ, φ ⇒ Δ   (for each accessible world)
      // In G3Km, this is handled with relational atoms
      // Simplified: □L creates a premise with φ in antecedent
      const premise = addToAntecedent(removeFromAntecedent(seq, index), formula.operand);
      results.push({ rule: '□L', premises: [premise] });
    } else if (isDiamond(formula)) {
      // ◇L: Γ, ◇ᵢφ ⇒ Δ  /  Γ, φ ⇒ Δ
      const premise = addToAntecedent(removeFromAntecedent(seq, index), formula.operand);
      results.push({ rule: '◇L', premises: [premise] });
    }
  }

  // Try right rules
  const rightPrincipal = findPrincipalFormula(seq, 'right');
  if (rightPrincipal) {
    const { index, formula } = rightPrincipal;

    if (isNot(formula)) {
      // ¬R: Γ ⇒ Δ, ¬φ  /  Γ, φ ⇒ Δ
      const premise = addToAntecedent(removeFromSuccedent(seq, index), formula.operand);
      results.push({ rule: '¬R', premises: [premise] });
    } else if (isAnd(formula)) {
      // ∧R: Γ ⇒ Δ, φ∧ψ  /  Γ ⇒ Δ, φ    Γ ⇒ Δ, ψ
      const p1 = addToSuccedent(removeFromSuccedent(seq, index), formula.left);
      const p2 = addToSuccedent(removeFromSuccedent(seq, index), formula.right);
      results.push({ rule: '∧R', premises: [p1, p2] });
    } else if (isOr(formula)) {
      // ∨R: Γ ⇒ Δ, φ∨ψ  /  Γ ⇒ Δ, φ, ψ
      const premise = addToSuccedent(addToSuccedent(removeFromSuccedent(seq, index), formula.left), formula.right);
      results.push({ rule: '∨R', premises: [premise] });
    } else if (isImp(formula)) {
      // →R: Γ ⇒ Δ, φ→ψ  /  Γ, φ ⇒ Δ, ψ
      const premise = addToSuccedent(addToAntecedent(removeFromSuccedent(seq, index), formula.left), formula.right);
      results.push({ rule: '→R', premises: [premise] });
    } else if (isIff(formula)) {
      // ↔R: Γ ⇒ Δ, φ↔ψ  /  Γ, φ ⇒ Δ, ψ    Γ, ψ ⇒ Δ, φ
      const p1 = addToSuccedent(addToAntecedent(removeFromSuccedent(seq, index), formula.left), formula.right);
      const p2 = addToSuccedent(addToAntecedent(removeFromSuccedent(seq, index), formula.right), formula.left);
      results.push({ rule: '↔R', premises: [p1, p2] });
    } else if (isBox(formula)) {
      // □R: Γ ⇒ Δ, □ᵢφ  /  Γ ⇒ Δ, φ   (with side condition)
      const premise = addToSuccedent(removeFromSuccedent(seq, index), formula.operand);
      results.push({ rule: '□R', premises: [premise] });
    } else if (isDiamond(formula)) {
      // ◇R: Γ ⇒ Δ, ◇ᵢφ  /  Γ ⇒ Δ, φ
      const premise = addToSuccedent(removeFromSuccedent(seq, index), formula.operand);
      results.push({ rule: '◇R', premises: [premise] });
    }
  }

  // Structural rules (weakening, contraction)
  // Weakening Left: Γ ⇒ Δ  /  Γ, φ ⇒ Δ
  // Weakening Right: Γ ⇒ Δ  /  Γ ⇒ Δ, φ
  // Contraction Left: Γ, φ, φ ⇒ Δ  /  Γ, φ ⇒ Δ
  // Contraction Right: Γ ⇒ Δ, φ, φ  /  Γ ⇒ Δ, φ

  return results;
}

export function proveSequent(
  formula: Formula,
  maxDepth: number = 30
): SequentProofState {
  const initialSequent = createSequent([], [{ formula }]);
  return searchProof(initialSequent, 0, maxDepth);
}

function searchProof(
  seq: Sequent,
  depth: number,
  maxDepth: number
): SequentProofState {
  if (depth > maxDepth) {
    return {
      root: { sequent: seq, rule: 'CUTOFF', children: [], closed: false },
      closed: false,
      proofHeight: depth,
    };
  }

  const axiom = isAxiom(seq);
  if (axiom.axiom) {
    return {
      root: { sequent: seq, rule: 'ID', children: [], closed: true, axiom: axiom.reason },
      closed: true,
      proofHeight: depth,
    };
  }

  const ruleApplications = applyRules(seq);
  if (ruleApplications.length === 0) {
    return {
      root: { sequent: seq, rule: 'STUCK', children: [], closed: false },
      closed: false,
      proofHeight: depth,
    };
  }

  // Try each rule application
  for (const { rule, premises } of ruleApplications) {
    const childResults = premises.map(p => searchProof(p, depth + 1, maxDepth));
    const allClosed = childResults.every(r => r.closed);

    if (allClosed) {
      return {
        root: {
          sequent: seq,
          rule,
          children: childResults.map(r => r.root),
          closed: true,
        },
        closed: true,
        proofHeight: Math.max(...childResults.map(r => r.proofHeight)),
      };
    }
  }

  // No proof found
  const childResults = ruleApplications[0].premises.map(p => searchProof(p, depth + 1, maxDepth));
  return {
    root: {
      sequent: seq,
      rule: ruleApplications[0].rule,
      children: childResults.map(r => r.root),
      closed: false,
    },
    closed: false,
    proofHeight: Math.max(...childResults.map(r => r.proofHeight)),
  };
}

export function formatSequentProof(node: SequentNode, indent: number = 0): string {
  const prefix = '  '.repeat(indent);
  const closed = node.closed ? ' ✓' : ' ✗';
  const axiom = node.axiom ? ` (${node.axiom})` : '';
  const line = `${prefix}${sequentToString(node.sequent)} [${node.rule}]${closed}${axiom}`;
  const children = node.children.map(c => formatSequentProof(c, indent + 1)).join('\n');
  return children ? `${line}\n${children}` : line;
}

export interface SequentProof {
  valid: boolean;
  root: SequentNode;
  stats: {
    nodesExplored: number;
    maxDepth: number;
  };
}

export function prove(formula: Formula): SequentProof {
  const result = proveSequent(formula);
  return {
    valid: result.closed,
    root: result.root,
    stats: {
      nodesExplored: countNodes(result.root),
      maxDepth: result.proofHeight,
    },
  };
}

function countNodes(node: SequentNode): number {
  return 1 + node.children.reduce((sum, c) => sum + countNodes(c), 0);
}