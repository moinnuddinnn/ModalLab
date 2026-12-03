/**
 * Multi-modal Kripke Models and Satisfaction Relation
 * Model = (Frame, Valuation) where Valuation: Prop → ℘(W)
 */

import { Formula, FormulaKind, ModalityIndex, isVariable, isNominal, isTrue, isFalse, isNot, isAnd, isOr, isImp, isIff, isBox, isDiamond, isAt, isDownarrow } from '../syntax/Formula.js';
import { KripkeFrame, World, AccessibilityRelation } from './Frame.js';

export type Valuation = Map<string, Set<World>>; // propositional variable -> set of worlds

export interface ModelState {
  world: World;
  assignment: Map<string, World>; // state variables for hybrid logic ↓x.φ
}

export class KripkeModel {
  readonly frame: KripkeFrame;
  readonly valuation: Valuation;

  constructor(frame: KripkeFrame) {
    this.frame = frame;
    this.valuation = new Map();
  }

  // Valuation management
  setValuation(prop: string, worlds: Iterable<World>): this {
    const worldSet = new Set(worlds);
    // Verify all worlds exist in frame
    for (const w of worldSet) {
      if (!this.frame.hasWorld(w)) {
        throw new Error(`World ${w} not in frame`);
      }
    }
    this.valuation.set(prop, worldSet);
    return this;
  }

  addToValuation(prop: string, world: World): this {
    if (!this.frame.hasWorld(world)) {
      throw new Error(`World ${world} not in frame`);
    }
    let set = this.valuation.get(prop);
    if (!set) {
      set = new Set();
      this.valuation.set(prop, set);
    }
    set.add(world);
    return this;
  }

  removeFromValuation(prop: string, world: World): this {
    const set = this.valuation.get(prop);
    if (set) set.delete(world);
    return this;
  }

  getValuation(prop: string): Set<World> {
    return this.valuation.get(prop) ?? new Set();
  }

  isTrueAt(prop: string, world: World): boolean {
    return this.valuation.get(prop)?.has(world) ?? false;
  }

  getAllPropositions(): string[] {
    return Array.from(this.valuation.keys()).sort();
  }

  // Satisfaction relation: M, w ⊨ φ
  satisfies(formula: Formula, world: World, assignment: Map<string, World> = new Map()): boolean {
    if (!this.frame.hasWorld(world)) {
      throw new Error(`World ${world} not in model`);
    }

    return this.evalFormula(formula, world, assignment);
  }

  private evalFormula(formula: Formula, world: World, assignment: Map<string, World>): boolean {
    switch (formula.kind) {
      case FormulaKind.Variable:
        return this.isTrueAt(formula.name, world);

      case FormulaKind.Nominal:
        // Nominals are true at exactly one world (their denotation)
        // For now, treat as propositional variable
        return this.isTrueAt(formula.name, world);

      case FormulaKind.True:
        return true;

      case FormulaKind.False:
        return false;

      case FormulaKind.Not:
        return !this.evalFormula(formula.operand, world, assignment);

      case FormulaKind.And:
        return this.evalFormula(formula.left, world, assignment) &&
               this.evalFormula(formula.right, world, assignment);

      case FormulaKind.Or:
        return this.evalFormula(formula.left, world, assignment) ||
               this.evalFormula(formula.right, world, assignment);

      case FormulaKind.Imp:
        return !this.evalFormula(formula.left, world, assignment) ||
               this.evalFormula(formula.right, world, assignment);

      case FormulaKind.Iff:
        return this.evalFormula(formula.left, world, assignment) ===
               this.evalFormula(formula.right, world, assignment);

      case FormulaKind.Box: {
        const successors = this.frame.getSuccessors(formula.modality, world);
        for (const succ of successors) {
          if (!this.evalFormula(formula.operand, succ, assignment)) {
            return false;
          }
        }
        return true; // Vacuously true if no successors
      }

      case FormulaKind.Diamond: {
        const successors = this.frame.getSuccessors(formula.modality, world);
        for (const succ of successors) {
          if (this.evalFormula(formula.operand, succ, assignment)) {
            return true;
          }
        }
        return false;
      }

      case FormulaKind.At: {
        // @i φ means φ is true at the world denoted by nominal i
        const nominalWorlds = this.valuation.get(formula.nominal.name);
        if (!nominalWorlds || nominalWorlds.size === 0) {
          return false; // Nominal not interpreted
        }
        // Nominal should denote exactly one world
        const nomWorld = nominalWorlds.values().next().value;
        if (nomWorld === undefined) return false;
        return this.evalFormula(formula.operand, nomWorld, assignment);
      }

      case FormulaKind.Downarrow: {
        // ↓x.φ binds x to current world
        const newAssignment = new Map(assignment);
        newAssignment.set(formula.variable, world);
        return this.evalFormula(formula.operand, world, newAssignment);
      }
    }
  }

  // Get all worlds satisfying a formula
  satisfyingWorlds(formula: Formula, assignment: Map<string, World> = new Map()): World[] {
    const result: World[] = [];
    for (const w of this.frame.getWorlds()) {
      if (this.satisfies(formula, w, assignment)) {
        result.push(w);
      }
    }
    return result;
  }

  // Check if formula is valid in this model (true at all worlds)
  isValid(formula: Formula, assignment: Map<string, World> = new Map()): boolean {
    for (const w of this.frame.getWorlds()) {
      if (!this.satisfies(formula, w, assignment)) {
        return false;
      }
    }
    return true;
  }

  // Check if formula is satisfiable in this model (true at some world)
  isSatisfiable(formula: Formula, assignment: Map<string, World> = new Map()): boolean {
    for (const w of this.frame.getWorlds()) {
      if (this.satisfies(formula, w, assignment)) {
        return true;
      }
    }
    return false;
  }

  // Counter-model finding: find world where formula is false
  findCountermodel(formula: Formula, assignment: Map<string, World> = new Map()): World | null {
    for (const w of this.frame.getWorlds()) {
      if (!this.satisfies(formula, w, assignment)) {
        return w;
      }
    }
    return null;
  }

  // Generate a description of the model
  describe(): string {
    const lines: string[] = [];
    lines.push('Kripke Model:');
    lines.push(this.frame.toString());
    lines.push('\nValuation:');
    for (const [prop, worlds] of this.valuation) {
      lines.push(`  ${prop}: {${Array.from(worlds).join(', ')}}`);
    }
    return lines.join('\n');
  }

  // Serialization
  toJSON(): object {
    return {
      frame: this.frame.toJSON(),
      valuation: Object.fromEntries(
        Array.from(this.valuation.entries()).map(([k, v]) => [k, Array.from(v)])
      ),
    };
  }

  static fromJSON(json: any): KripkeModel {
    const frame = KripkeFrame.fromJSON(json.frame);
    const model = new KripkeModel(frame);
    for (const [prop, worlds] of Object.entries(json.valuation)) {
      model.setValuation(prop, worlds as World[]);
    }
    return model;
  }
}

// Factory functions
export function createModel(frame: KripkeFrame): KripkeModel {
  return new KripkeModel(frame);
}

export function createS5Model(worlds: World[], valuation: Record<string, World[]> = {}): KripkeModel {
  const frame = new KripkeFrame();
  frame.addWorlds(worlds);
  // S5: universal relation for modality 1
  for (const w of worlds) {
    for (const v of worlds) {
      frame.addEdge(1 as ModalityIndex, w, v);
    }
  }
  const model = new KripkeModel(frame);
  for (const [prop, ws] of Object.entries(valuation)) {
    model.setValuation(prop, ws);
  }
  return model;
}

// Formula evaluation utilities
export function evaluateInAllModels(
  formula: Formula,
  frames: KripkeFrame[],
  maxModelsPerFrame: number = 100
): { valid: boolean; countermodels: KripkeModel[] } {
  const countermodels: KripkeModel[] = [];

  for (const frame of frames) {
    const props = getAllPropositionsInFormula(formula);
    const models = generateModels(frame, props, maxModelsPerFrame);

    for (const model of models) {
      if (!model.isValid(formula)) {
        countermodels.push(model);
        if (countermodels.length >= maxModelsPerFrame) break;
      }
    }
  }

  return { valid: countermodels.length === 0, countermodels };
}

function getAllPropositionsInFormula(formula: Formula): string[] {
  const props = new Set<string>();

  function collect(f: Formula) {
    if (isVariable(f) || isNominal(f)) {
      props.add(f.name);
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
  return Array.from(props);
}

function generateModels(frame: KripkeFrame, props: string[], maxModels: number): KripkeModel[] {
  const worlds = frame.getWorlds();
  const models: KripkeModel[] = [];

  // Generate all possible valuations (2^(n*|W|) combinations)
  // For large frames, sample randomly
  const totalCombinations = Math.pow(2, props.length * worlds.length);

  if (totalCombinations <= maxModels) {
    // Exhaustive
    for (let i = 0; i < totalCombinations; i++) {
      const model = new KripkeModel(frame);
      for (let pi = 0; pi < props.length; pi++) {
        const prop = props[pi];
        for (let wi = 0; wi < worlds.length; wi++) {
          const bitIndex = pi * worlds.length + wi;
          if ((i >> bitIndex) & 1) {
            model.addToValuation(prop, worlds[wi]);
          }
        }
      }
      models.push(model);
    }
  } else {
    // Random sampling
    for (let i = 0; i < maxModels; i++) {
      const model = new KripkeModel(frame);
      for (const prop of props) {
        for (const w of worlds) {
          if (Math.random() < 0.5) {
            model.addToValuation(prop, w);
          }
        }
      }
      models.push(model);
    }
  }

  return models;
}