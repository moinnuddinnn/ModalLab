/**
 * Neural-Symbolic Interface
 * Encodes formulas and proof states for neural network consumption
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
import { TableauxNode, TableauxBranch, TableauxRule } from '../proof/Tableaux.js';

export interface EncoderConfig {
  maxFormulaDepth: number;
  maxModalities: number;
  maxPrefixLength: number;
  vocabularySize: number;
  embeddingDim: number;
}

export const DEFAULT_ENCODER_CONFIG: EncoderConfig = {
  maxFormulaDepth: 10,
  maxModalities: 5,
  maxPrefixLength: 20,
  vocabularySize: 1000,
  embeddingDim: 128,
};

// Token types for sequence encoding
export const enum TokenType {
  PAD = 0,
  UNK = 1,
  // Formula tokens
  VAR_START = 10,
  NOMINAL_START = 100,
  TRUE = 200,
  FALSE = 201,
  NOT = 202,
  AND = 203,
  OR = 204,
  IMP = 205,
  IFF = 206,
  BOX = 207,
  DIAMOND = 208,
  AT = 209,
  DOWN = 210,
  MODALITY_BASE = 300, // MODALITY_BASE + i for modality i
  // Prefix tokens
  PREFIX_SEP = 400,
  PREFIX_ROOT = 401,
  // Proof state tokens
  SIGNED_T = 500,
  SIGNED_F = 501,
  RULE_BASE = 600, // RULE_BASE + rule index
  BRANCH_SEP = 700,
  BRANCH_END = 701,
  // Special
  CLS = 800,
  SEP = 801,
}

export class FormulaEncoder {
  private config: EncoderConfig;
  private varVocab: Map<string, number> = new Map();
  private nominalVocab: Map<string, number> = new Map();
  private nextVarId = TokenType.VAR_START;
  private nextNomId = TokenType.NOMINAL_START;

  constructor(config: Partial<EncoderConfig> = {}) {
    this.config = { ...DEFAULT_ENCODER_CONFIG, ...config };
  }

  // Encode a single formula to token sequence
  encodeFormula(formula: Formula): number[] {
    const tokens: number[] = [];
    this.encodeFormulaRec(formula, tokens, 0);
    return tokens;
  }

  private encodeFormulaRec(formula: Formula, tokens: number[], depth: number): void {
    if (depth > this.config.maxFormulaDepth) return;

    switch (formula.kind) {
      case FormulaKind.Variable: {
        if (!isVariable(formula)) break;
        let id = this.varVocab.get(formula.name);
        if (!id) {
          id = this.nextVarId++;
          this.varVocab.set(formula.name, id);
        }
        tokens.push(id);
        break;
      }
      case FormulaKind.Nominal: {
        if (!isNominal(formula)) break;
        let id = this.nominalVocab.get(formula.name);
        if (!id) {
          id = this.nextNomId++;
          this.nominalVocab.set(formula.name, id);
        }
        tokens.push(id);
        break;
      }
      case FormulaKind.True:
        tokens.push(TokenType.TRUE);
        break;
      case FormulaKind.False:
        tokens.push(TokenType.FALSE);
        break;
      case FormulaKind.Not:
        if (!isNot(formula)) break;
        tokens.push(TokenType.NOT);
        this.encodeFormulaRec(formula.operand, tokens, depth + 1);
        break;
      case FormulaKind.And:
        if (!isAnd(formula)) break;
        tokens.push(TokenType.AND);
        this.encodeFormulaRec(formula.left, tokens, depth + 1);
        this.encodeFormulaRec(formula.right, tokens, depth + 1);
        break;
      case FormulaKind.Or:
        if (!isOr(formula)) break;
        tokens.push(TokenType.OR);
        this.encodeFormulaRec(formula.left, tokens, depth + 1);
        this.encodeFormulaRec(formula.right, tokens, depth + 1);
        break;
      case FormulaKind.Imp:
        if (!isImp(formula)) break;
        tokens.push(TokenType.IMP);
        this.encodeFormulaRec(formula.left, tokens, depth + 1);
        this.encodeFormulaRec(formula.right, tokens, depth + 1);
        break;
      case FormulaKind.Iff:
        if (!isIff(formula)) break;
        tokens.push(TokenType.IFF);
        this.encodeFormulaRec(formula.left, tokens, depth + 1);
        this.encodeFormulaRec(formula.right, tokens, depth + 1);
        break;
      case FormulaKind.Box:
        if (!isBox(formula)) break;
        tokens.push(TokenType.BOX);
        tokens.push(TokenType.MODALITY_BASE + formula.modality);
        this.encodeFormulaRec(formula.operand, tokens, depth + 1);
        break;
      case FormulaKind.Diamond:
        if (!isDiamond(formula)) break;
        tokens.push(TokenType.DIAMOND);
        tokens.push(TokenType.MODALITY_BASE + formula.modality);
        this.encodeFormulaRec(formula.operand, tokens, depth + 1);
        break;
      case FormulaKind.At:
        if (!isAt(formula)) break;
        tokens.push(TokenType.AT);
        // Encode nominal
        let id = this.nominalVocab.get(formula.nominal.name);
        if (!id) {
          id = this.nextNomId++;
          this.nominalVocab.set(formula.nominal.name, id);
        }
        tokens.push(id);
        this.encodeFormulaRec(formula.operand, tokens, depth + 1);
        break;
      case FormulaKind.Downarrow:
        if (!isDownarrow(formula)) break;
        tokens.push(TokenType.DOWN);
        // Variable name as token (could extend vocab)
        tokens.push(TokenType.VAR_START + (formula.variable.charCodeAt(0) % 50));
        this.encodeFormulaRec(formula.operand, tokens, depth + 1);
        break;
    }
  }

  // Encode a tableaux branch for policy/value network input
  encodeBranch(branch: TableauxBranch, maxNodes: number = 50): number[] {
    const tokens: number[] = [TokenType.CLS];

    let count = 0;
    for (const node of branch.nodes) {
      if (count >= maxNodes) break;
      tokens.push(...this.encodeNode(node));
      tokens.push(TokenType.BRANCH_SEP);
      count++;
    }

    tokens.push(TokenType.BRANCH_END);
    tokens.push(TokenType.SEP);

    // Pad or truncate
    const maxLen = this.config.vocabularySize;
    if (tokens.length > maxLen) {
      return tokens.slice(0, maxLen);
    }
    while (tokens.length < maxLen) {
      tokens.push(TokenType.PAD);
    }
    return tokens;
  }

  private encodeNode(node: TableauxNode): number[] {
    const tokens: number[] = [];

    // Signed token
    tokens.push(node.signed ? TokenType.SIGNED_T : TokenType.SIGNED_F);

    // Prefix encoding
    tokens.push(...this.encodePrefix(node.prefix));

    // Formula encoding
    tokens.push(...this.encodeFormula(node.formula));

    // Rule encoding
    if (node.rule) {
      tokens.push(this.encodeRule(node.rule));
    }

    return tokens;
  }

  private encodePrefix(prefix: string): number[] {
    // Simple hash-based encoding for prefixes
    // "w" -> root, "w.1.2" -> [root, modality1, counter2]
    const tokens: number[] = [];

    if (prefix === 'w' || prefix === 'root') {
      tokens.push(TokenType.PREFIX_ROOT);
      return tokens;
    }

    const parts = prefix.split('.');
    for (let i = 0; i < parts.length && i < this.config.maxPrefixLength; i++) {
      const part = parts[i];
      if (i === 0) {
        tokens.push(TokenType.PREFIX_ROOT);
      } else if (i % 2 === 1) {
        // Modality index
        const mod = parseInt(part, 10);
        if (!isNaN(mod)) {
          tokens.push(TokenType.MODALITY_BASE + mod);
        }
      } else {
        // Counter - use a simple encoding
        const counter = parseInt(part, 10);
        if (!isNaN(counter)) {
          tokens.push(TokenType.PREFIX_SEP + (counter % 10));
        }
      }
    }

    return tokens;
  }

  private encodeRule(rule: TableauxRule): number {
    const ruleMap: Record<TableauxRule, number> = {
      'T-∧': 0, 'F-∧': 1,
      'T-∨': 2, 'F-∨': 3,
      'T-→': 4, 'F-→': 5,
      'T-↔': 6, 'F-↔': 7,
      'T-¬': 8, 'F-¬': 9,
      'T-□': 10, 'F-□': 11,
      'T-◇': 12, 'F-◇': 13,
      'T-@': 14, 'F-@': 15,
      'T-↓': 16, 'F-↓': 17,
      'T-□-K': 18, 'F-◇-K': 19,
      'REFLEXIVITY': 20, 'SYMMETRY': 21, 'TRANSITIVITY': 22,
      'EUCLIDEAN': 23, 'SERIAL': 24,
    };
    return TokenType.RULE_BASE + (ruleMap[rule] ?? 0);
  }

  // Get vocabulary size for model initialization
  getVocabSize(): number {
    return Math.max(
      this.config.vocabularySize,
      this.nextVarId,
      this.nextNomId,
      TokenType.RULE_BASE + 30
    );
  }

  // Reset vocabularies (for new training run)
  resetVocab(): void {
    this.varVocab.clear();
    this.nominalVocab.clear();
    this.nextVarId = TokenType.VAR_START;
    this.nextNomId = TokenType.NOMINAL_START;
  }
}

// Proof state encoder for neural guidance
export interface ProofStateEncoding {
  formulaTokens: number[];
  branchTokens: number[][];
  currentBranch: number;
  validActions: number[]; // Encoded valid rule applications
  actionMasks: number[][]; // Valid actions per branch
}

export class ProofStateEncoder {
  private formulaEncoder: FormulaEncoder;

  constructor(config?: Partial<EncoderConfig>) {
    this.formulaEncoder = new FormulaEncoder(config);
  }

  // Encode complete proof state for neural network
  encodeState(
    formula: Formula,
    branches: TableauxBranch[],
    currentBranchIdx: number
  ): ProofStateEncoding {
    const formulaTokens = this.formulaEncoder.encodeFormula(formula);

    const branchTokens: number[][] = [];
    const validActions: number[] = [];
    const actionMasks: number[][] = [];

    for (let i = 0; i < branches.length; i++) {
      branchTokens.push(this.formulaEncoder.encodeBranch(branches[i]));
      // For now, all actions valid - would be computed from actual proof state
      const actions = this.getValidActions(branches[i]);
      validActions.push(...actions);
      actionMasks.push(this.actionMask(actions));
    }

    return {
      formulaTokens,
      branchTokens,
      currentBranch: currentBranchIdx,
      validActions,
      actionMasks,
    };
  }

  private getValidActions(branch: TableauxBranch): number[] {
    // Determine valid rule applications for this branch
    // Returns encoded rule indices
    const actions: number[] = [];
    // Simplified: all propositional rules always valid
    // Modal rules depend on formula structure
    return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]; // T-∧, F-∧, T-∨, F-∨, T-→, F-→, T-↔, F-↔, T-¬, F-¬
  }

  private actionMask(actions: number[]): number[] {
    const mask = new Array(25).fill(0); // 25 possible rules
    for (const a of actions) mask[a] = 1;
    return mask;
  }
}

// Training data format
export interface TrainingExample {
  input: ProofStateEncoding;
  targetAction: number; // Encoded rule application
  targetValue: number;  // Proof success probability [0, 1]
  reward: number;       // Final reward (1 for closed, 0 for open)
}

export interface BatchData {
  formulaTokens: number[][];      // [batch, seq_len]
  branchTokens: number[][][];     // [batch, num_branches, seq_len]
  currentBranch: number[];        // [batch]
  actionMasks: number[][][];      // [batch, num_branches, num_actions]
  targetActions: number[];        // [batch]
  targetValues: number[];         // [batch]
  rewards: number[];              // [batch]
}

export function collateBatch(examples: TrainingExample[]): BatchData {
  const maxBranches = Math.max(...examples.map(e => e.input.branchTokens.length));
  const maxFormulaLen = Math.max(...examples.map(e => e.input.formulaTokens.length));
  const maxBranchLen = Math.max(...examples.flatMap(e => e.input.branchTokens.map(b => b.length)));

  const batchSize = examples.length;

  const formulaTokens = examples.map(e =>
    padOrTruncate(e.input.formulaTokens, maxFormulaLen)
  );

  const branchTokens: number[][][] = [];
  const actionMasks: number[][][] = [];

  for (const e of examples) {
    const branches: number[][] = [];
    const masks: number[][] = [];

    for (let i = 0; i < maxBranches; i++) {
      if (i < e.input.branchTokens.length) {
        branches.push(padOrTruncate(e.input.branchTokens[i], maxBranchLen));
        masks.push(padOrTruncate(e.input.actionMasks[i], 25));
      } else {
        branches.push(new Array(maxBranchLen).fill(TokenType.PAD));
        masks.push(new Array(25).fill(0));
      }
    }
    branchTokens.push(branches);
    actionMasks.push(masks);
  }

  return {
    formulaTokens,
    branchTokens,
    currentBranch: examples.map(e => e.input.currentBranch),
    actionMasks,
    targetActions: examples.map(e => e.targetAction),
    targetValues: examples.map(e => e.targetValue),
    rewards: examples.map(e => e.reward),
  };
}

function padOrTruncate(arr: number[], targetLen: number): number[] {
  if (arr.length >= targetLen) return arr.slice(0, targetLen);
  return [...arr, ...new Array(targetLen - arr.length).fill(TokenType.PAD)];
}

// Decoder for neural network outputs
export interface DecodedAction {
  rule: TableauxRule;
  nodeIndex: number;
  branchIndex: number;
  newPrefix?: string;
}

export function decodeAction(actionIdx: number, branch: TableauxBranch): DecodedAction | null {
  const ruleMap: TableauxRule[] = [
    'T-∧', 'F-∧', 'T-∨', 'F-∨', 'T-→', 'F-→', 'T-↔', 'F-↔', 'T-¬', 'F-¬',
    'T-□', 'F-□', 'T-◇', 'F-◇', 'T-@', 'F-@', 'T-↓', 'F-↓',
    'T-□-K', 'F-◇-K', 'REFLEXIVITY', 'SYMMETRY', 'TRANSITIVITY', 'EUCLIDEAN', 'SERIAL',
  ];

  const rule = ruleMap[actionIdx];
  if (!rule) return null;

  // Find applicable node in branch
  for (let i = 0; i < branch.nodes.length; i++) {
    const node = branch.nodes[i];
    if (!node.closed && node.children.length === 0 && !isLiteral(node.formula)) {
      return {
        rule,
        nodeIndex: i,
        branchIndex: 0,
      };
    }
  }

  return null;
}

function isLiteral(f: Formula): boolean {
  return (
    isTrue(f) || isFalse(f) ||
    isVariable(f) || isNominal(f) ||
    (isNot(f) && (isVariable(f.operand) || isNominal(f.operand) || isTrue(f.operand) || isFalse(f.operand)))
  );
}

