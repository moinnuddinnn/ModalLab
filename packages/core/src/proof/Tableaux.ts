/**
 * Prefixed Tableaux Calculus for Multi-modal Logic K
 *
 * Prefixes represent paths in the Kripke model: w, w.1, w.1.2, etc.
 * Each modality has its own accessibility relation.
 */

import { Formula, FormulaKind, ModalityIndex, isTrue, isFalse, isNot, isAnd, isOr, isImp, isIff, isBox, isDiamond, isAt, isDownarrow, isVariable, isNominal, not, box, diamond, nnf } from '../syntax/Formula.js';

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

export type Prefix = string; // e.g., "w", "w.1", "w.1.2"

export interface TableauxNode {
  readonly prefix: Prefix;
  readonly formula: Formula;
  readonly signed: boolean; // true = T (true), false = F (false)
  readonly children: TableauxNode[];
  readonly rule?: TableauxRule;
  readonly closed: boolean;
  readonly closeReason?: string;
}

export type TableauxRule =
  | 'T-∧' | 'F-∧'
  | 'T-∨' | 'F-∨'
  | 'T-→' | 'F-→'
  | 'T-↔' | 'F-↔'
  | 'T-¬' | 'F-¬'
  | 'T-□' | 'F-□'
  | 'T-◇' | 'F-◇'
  | 'T-@' | 'F-@'
  | 'T-↓' | 'F-↓'
  | 'T-□-K' | 'F-◇-K' // K-rule for modal operators
  | 'REFLEXIVITY' | 'SYMMETRY' | 'TRANSITIVITY' | 'EUCLIDEAN' | 'SERIAL';

export interface TableauxBranch {
  readonly nodes: TableauxNode[];
  readonly closed: boolean;
  readonly closeReason?: string;
  readonly prefixCounter: number;
}

export interface TableauxState {
  readonly branches: TableauxBranch[];
  readonly rules: TableauxRuleSet;
  readonly maxDepth: number;
  readonly loopCheck: boolean;
}

export interface TableauxRuleSet {
  // Propositional
  conjunction: boolean;
  disjunction: boolean;
  implication: boolean;
  equivalence: boolean;
  negation: boolean;
  // Modal
  box: boolean;
  diamond: boolean;
  // Hybrid
  at: boolean;
  downarrow: boolean;
  // Frame properties (for T, S4, S5, etc.)
  reflexivity: boolean;
  symmetry: boolean;
  transitivity: boolean;
  euclidean: boolean;
  seriality: boolean;
}

export const DEFAULT_RULES: TableauxRuleSet = {
  conjunction: true,
  disjunction: true,
  implication: true,
  equivalence: true,
  negation: true,
  box: true,
  diamond: true,
  at: true,
  downarrow: true,
  reflexivity: false,
  symmetry: false,
  transitivity: false,
  euclidean: false,
  seriality: false,
};

export const S4_RULES: TableauxRuleSet = {
  ...DEFAULT_RULES,
  reflexivity: true,
  transitivity: true,
};

export const S5_RULES: TableauxRuleSet = {
  ...DEFAULT_RULES,
  reflexivity: true,
  symmetry: true,
  transitivity: true,
};

function createNode(
  prefix: Prefix,
  formula: Formula,
  signed: boolean,
  rule?: TableauxRule
): TableauxNode {
  return {
    prefix,
    formula,
    signed,
    children: [],
    rule,
    closed: false,
  };
}

function closeNode(node: TableauxNode, reason: string): TableauxNode {
  return { ...node, closed: true, closeReason: reason };
}

function isContradiction(nodes: TableauxNode[]): { contradiction: boolean; reason: string } {
  const trueFormulas = new Map<string, Formula>();
  const falseFormulas = new Map<string, Formula>();

  for (const node of nodes) {
    const key = formulaToKey(node.formula);
    if (node.signed) {
      if (falseFormulas.has(key)) {
        return { contradiction: true, reason: `${formulaToString(node.formula)} and its negation` };
      }
      trueFormulas.set(key, node.formula);
    } else {
      if (trueFormulas.has(key)) {
        return { contradiction: true, reason: `${formulaToString(node.formula)} and its negation` };
      }
      falseFormulas.set(key, node.formula);
    }
  }

  // Check for explicit ⊤/⊥ contradictions
  for (const node of nodes) {
    if (node.signed && isFalse(node.formula)) {
      return { contradiction: true, reason: '⊥ is true' };
    }
    if (!node.signed && isTrue(node.formula)) {
      return { contradiction: true, reason: '⊤ is false' };
    }
  }

  return { contradiction: false, reason: '' };
}

function formulaToKey(f: Formula): string {
  return `${f.kind}:${JSON.stringify(f)}`;
}

function formulaToString(f: Formula): string {
  switch (f.kind) {
    case FormulaKind.Variable: return f.name;
    case FormulaKind.Nominal: return f.name;
    case FormulaKind.True: return '⊤';
    case FormulaKind.False: return '⊥';
    case FormulaKind.Not: return `¬${formulaToString(f.operand)}`;
    case FormulaKind.And: return `(${formulaToString(f.left)} ∧ ${formulaToString(f.right)})`;
    case FormulaKind.Or: return `(${formulaToString(f.left)} ∨ ${formulaToString(f.right)})`;
    case FormulaKind.Imp: return `(${formulaToString(f.left)} → ${formulaToString(f.right)})`;
    case FormulaKind.Iff: return `(${formulaToString(f.left)} ↔ ${formulaToString(f.right)})`;
    case FormulaKind.Box: return `□${f.modality}${formulaToString(f.operand)}`;
    case FormulaKind.Diamond: return `◇${f.modality}${formulaToString(f.operand)}`;
    case FormulaKind.At: return `@${f.nominal.name}${formulaToString(f.operand)}`;
    case FormulaKind.Downarrow: return `↓${f.variable}.${formulaToString(f.operand)}`;
  }
}

function newPrefix(base: Prefix, modality: ModalityIndex, counter: number): Prefix {
  return `${base}.${modality}.${counter}`;
}

function applyPropositionalRules(
  branch: TableauxBranch,
  node: TableauxNode,
  rules: TableauxRuleSet
): TableauxBranch {
  const newNodes: TableauxNode[] = [];
  let ruleApplied: TableauxRule | null = null;

  if (node.closed) return branch;

  const { formula, signed, prefix } = node;

  // T-∧: T(φ ∧ ψ) → Tφ, Tψ
  if (signed && isAnd(formula) && rules.conjunction) {
    newNodes.push(createNode(prefix, formula.left, true, 'T-∧'));
    newNodes.push(createNode(prefix, formula.right, true, 'T-∧'));
    ruleApplied = 'T-∧';
  }
  // F-∧: F(φ ∧ ψ) → Fφ | Fψ (branch split)
  else if (!signed && isAnd(formula) && rules.conjunction) {
    ruleApplied = 'F-∧';
    // Handled by branch splitting in main loop
  }
  // T-∨: T(φ ∨ ψ) → Tφ | Tψ (branch split)
  else if (signed && isOr(formula) && rules.disjunction) {
    ruleApplied = 'T-∨';
    // Handled by branch splitting
  }
  // F-∨: F(φ ∨ ψ) → Fφ, Fψ
  else if (!signed && isOr(formula) && rules.disjunction) {
    newNodes.push(createNode(prefix, formula.left, false, 'F-∨'));
    newNodes.push(createNode(prefix, formula.right, false, 'F-∨'));
    ruleApplied = 'F-∨';
  }
  // T-→: T(φ → ψ) → Fφ | Tψ (branch split)
  else if (signed && isImp(formula) && rules.implication) {
    ruleApplied = 'T-→';
    // Handled by branch splitting
  }
  // F-→: F(φ → ψ) → Tφ, Fψ
  else if (!signed && isImp(formula) && rules.implication) {
    newNodes.push(createNode(prefix, formula.left, true, 'F-→'));
    newNodes.push(createNode(prefix, formula.right, false, 'F-→'));
    ruleApplied = 'F-→';
  }
  // T-↔: T(φ ↔ ψ) → Tφ,Tψ | Fφ,Fψ (branch split)
  else if (signed && isIff(formula) && rules.equivalence) {
    ruleApplied = 'T-↔';
    // Handled by branch splitting
  }
  // F-↔: F(φ ↔ ψ) → Tφ,Fψ | Fφ,Tψ (branch split)
  else if (!signed && isIff(formula) && rules.equivalence) {
    ruleApplied = 'F-↔';
    // Handled by branch splitting
  }
  // T-¬: T(¬φ) → Fφ
  else if (signed && isNot(formula) && rules.negation) {
    newNodes.push(createNode(prefix, formula.operand, false, 'T-¬'));
    ruleApplied = 'T-¬';
  }
  // F-¬: F(¬φ) → Tφ
  else if (!signed && isNot(formula) && rules.negation) {
    newNodes.push(createNode(prefix, formula.operand, true, 'F-¬'));
    ruleApplied = 'F-¬';
  }

  // For branch-splitting rules, return special marker
  if (ruleApplied && newNodes.length === 0) {
    return { ...branch, nodes: [...branch.nodes, { ...node, rule: ruleApplied }] };
  }

  // Add new nodes to branch
  const updatedNodes = branch.nodes.map(n => n === node ? { ...n, children: newNodes } : n);
  return { ...branch, nodes: [...updatedNodes, ...newNodes] };
}

function applyModalRules(
  branch: TableauxBranch,
  node: TableauxNode,
  rules: TableauxRuleSet,
  prefixCounter: number
): { branch: TableauxNode[]; newPrefixCounter: number } {
  const newNodes: TableauxNode[] = [];
  let ruleApplied: TableauxRule | null = null;
  let counter = prefixCounter;

  if (node.closed) return { branch: branch.nodes, newPrefixCounter: counter };

  const { formula, signed, prefix } = node;

  // T-□: T(□ᵢφ) at prefix σ → Tφ at σ.i.n for each successor
  // In prefixed tableaux, we create a new prefix when needed
  if (signed && isBox(formula) && rules.box) {
    // For T□, we don't immediately expand - we wait for a ◇ or explicit request
    // But we can apply the K-rule: if we have T□φ at σ and T◇ψ at σ,
    // we can create a new world with Tφ, Tψ
    ruleApplied = 'T-□';
  }
  // F-◇: F(◇ᵢφ) at prefix σ → Fφ at σ.i.n for each successor
  else if (!signed && isDiamond(formula) && rules.diamond) {
    ruleApplied = 'F-◇';
  }
  // T-◇: T(◇ᵢφ) → create new prefix σ.i.n with Tφ
  else if (signed && isDiamond(formula) && rules.diamond) {
    counter++;
    const newPref = newPrefix(prefix, formula.modality, counter);
    newNodes.push(createNode(newPref, formula.operand, true, 'T-◇'));
    ruleApplied = 'T-◇';
  }
  // F-□: F(□ᵢφ) → create new prefix σ.i.n with Fφ
  else if (!signed && isBox(formula) && rules.box) {
    counter++;
    const newPref = newPrefix(prefix, formula.modality, counter);
    newNodes.push(createNode(newPref, formula.operand, false, 'F-□'));
    ruleApplied = 'F-□';
  }

  // Hybrid logic rules
  else if (signed && isAt(formula) && rules.at) {
    // T(@i φ) at σ → Tφ at i (where i is a nominal prefix)
    ruleApplied = 'T-@';
  }
  else if (!signed && isAt(formula) && rules.at) {
    ruleApplied = 'F-@';
  }
  else if (signed && isDownarrow(formula) && rules.downarrow) {
    // T(↓x.φ) at σ → Tφ[x:=σ] at σ
    ruleApplied = 'T-↓';
  }
  else if (!signed && isDownarrow(formula) && rules.downarrow) {
    ruleApplied = 'F-↓';
  }

  // Frame property rules
  if (ruleApplied && newNodes.length > 0) {
    const updatedBranch = branch.nodes.map(n => n === node ? { ...n, children: newNodes, rule: ruleApplied } : n);
    return { branch: [...updatedBranch, ...newNodes], newPrefixCounter: counter };
  }

  return { branch: branch.nodes, newPrefixCounter: counter };
}

function checkLoop(branch: TableauxBranch, node: TableauxNode): boolean {
  // Simple loop check: same formula at same prefix
  const key = `${node.prefix}:${formulaToKey(node.formula)}:${node.signed}`;
  for (const n of branch.nodes) {
    if (n !== node) {
      const nKey = `${n.prefix}:${formulaToKey(n.formula)}:${n.signed}`;
      if (nKey === key) return true;
    }
  }
  return false;
}

export function buildTableaux(
  formula: Formula,
  rules: TableauxRuleSet = DEFAULT_RULES,
  maxDepth: number = 50,
  loopCheck: boolean = true
): { proof: TableauxNode; valid: boolean; countermodels: TableauxBranch[] } {
  // Start with Fφ at root prefix "w" (trying to prove validity by refutation)
  const root = createNode('w', formula, false);
  const initialBranch: TableauxBranch = {
    nodes: [root],
    closed: false,
    prefixCounter: 0,
  };

  let branches: TableauxBranch[] = [initialBranch];
  let depth = 0;

  while (branches.some(b => !b.closed) && depth < maxDepth) {
    const newBranches: TableauxBranch[] = [];
    let progress = false;

    for (const branch of branches) {
      if (branch.closed) {
        newBranches.push(branch);
        continue;
      }

      // Find an unprocessed non-literal node
      const expandable = branch.nodes.find(n =>
        !n.closed &&
        n.children.length === 0 &&
        !isLiteral(n.formula)
      );

      if (!expandable) {
        // Check for contradictions
        const { contradiction, reason } = isContradiction(branch.nodes.filter(n => !n.closed));
        if (contradiction) {
          newBranches.push({ ...branch, closed: true, closeReason: reason });
        } else {
          newBranches.push(branch); // Open branch = countermodel
        }
        continue;
      }

      // Apply propositional rules (may split branches)
      const propResult = applyPropositionalRules(branch, expandable, rules);

      // Check if rule caused a split
      const splitRules = ['F-∧', 'T-∨', 'T-→', 'T-↔', 'F-↔'];
      if (splitRules.includes(propResult.nodes[propResult.nodes.length - 1]?.rule ?? '')) {
        const rule = propResult.nodes[propResult.nodes.length - 1].rule!;
        let splitBranches: TableauxBranch[] = [];

        if (rule === 'F-∧') {
          // F(φ ∧ ψ) → Fφ | Fψ
          const f = expandable.formula;
          if (!isAndF(f)) throw new Error('Expected conjunction');
          const left = createNode(expandable.prefix, f.left, false, 'F-∧');
          const right = createNode(expandable.prefix, f.right, false, 'F-∧');
          splitBranches = [
            { ...branch, nodes: [...branch.nodes.filter(n => n !== expandable), left] },
            { ...branch, nodes: [...branch.nodes.filter(n => n !== expandable), right] },
          ];
        } else if (rule === 'T-∨') {
          const f = expandable.formula;
          if (!isOrF(f)) throw new Error('Expected disjunction');
          const left = createNode(expandable.prefix, f.left, true, 'T-∨');
          const right = createNode(expandable.prefix, f.right, true, 'T-∨');
          splitBranches = [
            { ...branch, nodes: [...branch.nodes.filter(n => n !== expandable), left] },
            { ...branch, nodes: [...branch.nodes.filter(n => n !== expandable), right] },
          ];
        } else if (rule === 'T-→') {
          const f = expandable.formula;
          if (!isImpF(f)) throw new Error('Expected implication');
          const left = createNode(expandable.prefix, f.left, false, 'T-→');
          const right = createNode(expandable.prefix, f.right, true, 'T-→');
          splitBranches = [
            { ...branch, nodes: [...branch.nodes.filter(n => n !== expandable), left] },
            { ...branch, nodes: [...branch.nodes.filter(n => n !== expandable), right] },
          ];
        } else if (rule === 'T-↔') {
          const f = expandable.formula;
          if (!isIffF(f)) throw new Error('Expected equivalence');
          splitBranches = [
            { ...branch, nodes: [...branch.nodes.filter(n => n !== expandable),
              createNode(expandable.prefix, f.left, true, 'T-↔'),
              createNode(expandable.prefix, f.right, true, 'T-↔')] },
            { ...branch, nodes: [...branch.nodes.filter(n => n !== expandable),
              createNode(expandable.prefix, f.left, false, 'T-↔'),
              createNode(expandable.prefix, f.right, false, 'T-↔')] },
          ];
        } else if (rule === 'F-↔') {
          const f = expandable.formula;
          if (!isIffF(f)) throw new Error('Expected equivalence');
          splitBranches = [
            { ...branch, nodes: [...branch.nodes.filter(n => n !== expandable),
              createNode(expandable.prefix, f.left, true, 'F-↔'),
              createNode(expandable.prefix, f.right, false, 'F-↔')] },
            { ...branch, nodes: [...branch.nodes.filter(n => n !== expandable),
              createNode(expandable.prefix, f.left, false, 'F-↔'),
              createNode(expandable.prefix, f.right, true, 'F-↔')] },
          ];
        }

        // Process each split branch
        for (const sb of splitBranches) {
          const { contradiction, reason } = isContradiction(sb.nodes.filter(n => !n.closed));
          if (contradiction) {
            newBranches.push({ ...sb, closed: true, closeReason: reason });
          } else {
            newBranches.push({ ...sb, prefixCounter: branch.prefixCounter });
          }
        }
        progress = true;
      } else {
        // No split, check modal rules
        const modalResult = applyModalRules(propResult, expandable, rules, branch.prefixCounter);
        const updatedBranch = { ...propResult, nodes: modalResult.branch, prefixCounter: modalResult.newPrefixCounter };

        // Check contradictions after modal expansion
        const { contradiction, reason } = isContradiction(updatedBranch.nodes.filter(n => !n.closed));
        if (contradiction) {
          newBranches.push({ ...updatedBranch, closed: true, closeReason: reason });
        } else if (loopCheck && checkLoop(updatedBranch, expandable)) {
          newBranches.push({ ...updatedBranch, closed: true, closeReason: 'Loop detected' });
        } else {
          newBranches.push(updatedBranch);
        }
        progress = true;
      }
    }

    if (!progress) break;
    branches = newBranches;
    depth++;
  }

  // Build proof tree from closed branches
  const closedBranches = branches.filter(b => b.closed);
  const openBranches = branches.filter(b => !b.closed);

  // Create root proof node
  const proofRoot: TableauxNode = {
    prefix: 'w',
    formula,
    signed: false,
    children: closedBranches.flatMap(b => b.nodes.filter(n => n.prefix === 'w')),
    closed: closedBranches.length > 0 && openBranches.length === 0,
    closeReason: openBranches.length === 0 ? 'All branches closed' : undefined,
  };

  return {
    proof: proofRoot,
    valid: openBranches.length === 0,
    countermodels: openBranches,
  };
}

function isLiteral(f: Formula): boolean {
  return (
    isTrue(f) ||
    isFalse(f) ||
    (isVariable(f) || isNominal(f)) ||
    (isNot(f) && (isVariable(f.operand) || isNominal(f.operand) || isTrue(f.operand) || isFalse(f.operand)))
  );
}

export function extractCountermodel(branch: TableauxBranch): KripkeModel | null {
  // Build a Kripke model from an open branch
  // This is a simplified extraction
  return null;
}

// Re-export KripkeModel for use in extraction
import { KripkeModel } from '../semantics/Model.js';

export interface TableauxProof {
  valid: boolean;
  root: TableauxNode;
  countermodels: TableauxBranch[];
  stats: {
    nodesExpanded: number;
    branchesExplored: number;
    maxDepth: number;
  };
}

export function prove(formula: Formula, rules: TableauxRuleSet = DEFAULT_RULES): TableauxProof {
  const result = buildTableaux(formula, rules);
  return {
    valid: result.valid,
    root: result.proof,
    countermodels: result.countermodels,
    stats: {
      nodesExpanded: countNodes(result.proof),
      branchesExplored: result.countermodels.length + (result.valid ? 1 : 0),
      maxDepth: getMaxDepth(result.proof),
    },
  };
}

function countNodes(node: TableauxNode): number {
  return 1 + node.children.reduce((sum, c) => sum + countNodes(c), 0);
}

function getMaxDepth(node: TableauxNode, depth: number = 0): number {
  if (node.children.length === 0) return depth;
  return Math.max(...node.children.map(c => getMaxDepth(c, depth + 1)));
}

export function formatProof(node: TableauxNode, indent: number = 0): string {
  const prefix = '  '.repeat(indent);
  const sign = node.signed ? 'T' : 'F';
  const rule = node.rule ? ` [${node.rule}]` : '';
  const closed = node.closed ? ` ✗${node.closeReason ? ` (${node.closeReason})` : ''}` : '';
  const line = `${prefix}${sign} ${node.prefix}: ${formulaToString(node.formula)}${rule}${closed}`;
  const children = node.children.map(c => formatProof(c, indent + 1)).join('\n');
  return children ? `${line}\n${children}` : line;
}