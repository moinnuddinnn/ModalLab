/**
 * Multi-modal Kripke Frames
 * Frame = (W, {Rᵢ}ᵢ∈I) where W is a set of worlds and Rᵢ ⊆ W × W
 */

import { ModalityIndex } from '../syntax/Formula.js';

export type World = string | number;

export interface AccessibilityRelation {
  readonly modality: ModalityIndex;
  readonly edges: Set<string>; // Serialized as "w1->w2"
}

export interface FrameProperties {
  reflexive: boolean;
  symmetric: boolean;
  transitive: boolean;
  euclidean: boolean;
  serial: boolean;
  functional: boolean;
}

export const DEFAULT_FRAME_PROPERTIES: FrameProperties = {
  reflexive: false,
  symmetric: false,
  transitive: false,
  euclidean: false,
  serial: false,
  functional: false,
};

export class KripkeFrame {
  readonly worlds: Set<World>;
  readonly relations: Map<ModalityIndex, AccessibilityRelation>;
  readonly properties: Map<ModalityIndex, FrameProperties>;

  constructor() {
    this.worlds = new Set();
    this.relations = new Map();
    this.properties = new Map();
  }

  // World management
  addWorld(world: World): this {
    this.worlds.add(world);
    return this;
  }

  addWorlds(worlds: Iterable<World>): this {
    for (const w of worlds) this.worlds.add(w);
    return this;
  }

  removeWorld(world: World): this {
    this.worlds.delete(world);
    // Remove edges involving this world
    for (const rel of this.relations.values()) {
      const toRemove: string[] = [];
      for (const edge of rel.edges) {
        const [src, tgt] = edge.split('->');
        if (src === String(world) || tgt === String(world)) {
          toRemove.push(edge);
        }
      }
      for (const e of toRemove) rel.edges.delete(e);
    }
    return this;
  }

  hasWorld(world: World): boolean {
    return this.worlds.has(world);
  }

  getWorlds(): World[] {
    return Array.from(this.worlds);
  }

  getWorldCount(): number {
    return this.worlds.size;
  }

  // Relation management
  getRelation(modality: ModalityIndex): AccessibilityRelation {
    let rel = this.relations.get(modality);
    if (!rel) {
      rel = { modality, edges: new Set() };
      this.relations.set(modality, rel);
    }
    return rel;
  }

  addEdge(modality: ModalityIndex, from: World, to: World): this {
    if (!this.worlds.has(from) || !this.worlds.has(to)) {
      throw new Error(`World(s) not in frame: ${from}, ${to}`);
    }
    const rel = this.getRelation(modality);
    rel.edges.add(`${from}->${to}`);
    return this;
  }

  addEdges(modality: ModalityIndex, edges: Iterable<[World, World]>): this {
    for (const [from, to] of edges) this.addEdge(modality, from, to);
    return this;
  }

  removeEdge(modality: ModalityIndex, from: World, to: World): this {
    const rel = this.relations.get(modality);
    if (rel) rel.edges.delete(`${from}->${to}`);
    return this;
  }

  hasEdge(modality: ModalityIndex, from: World, to: World): boolean {
    const rel = this.relations.get(modality);
    return rel?.edges.has(`${from}->${to}`) ?? false;
  }

  getSuccessors(modality: ModalityIndex, world: World): World[] {
    const rel = this.relations.get(modality);
    if (!rel) return [];

    const successors: World[] = [];
    const prefix = `${world}->`;
    for (const edge of rel.edges) {
      if (edge.startsWith(prefix)) {
        successors.push(this.deserializeWorld(edge.slice(prefix.length)));
      }
    }
    return successors;
  }

  getPredecessors(modality: ModalityIndex, world: World): World[] {
    const rel = this.relations.get(modality);
    if (!rel) return [];

    const predecessors: World[] = [];
    const suffix = `->${world}`;
    for (const edge of rel.edges) {
      if (edge.endsWith(suffix)) {
        predecessors.push(this.deserializeWorld(edge.slice(0, -suffix.length)));
      }
    }
    return predecessors;
  }

  getAllEdges(modality: ModalityIndex): [World, World][] {
    const rel = this.relations.get(modality);
    if (!rel) return [];

    const edges: [World, World][] = [];
    for (const edge of rel.edges) {
      const [src, tgt] = edge.split('->');
      edges.push([this.deserializeWorld(src), this.deserializeWorld(tgt)]);
    }
    return edges;
  }

  getModalities(): ModalityIndex[] {
    return Array.from(this.relations.keys()).sort((a, b) => a - b);
  }

  // Frame property checking
  checkProperties(modality: ModalityIndex): FrameProperties {
    const cached = this.properties.get(modality);
    if (cached) return cached;

    const rel = this.relations.get(modality);
    if (!rel) return { ...DEFAULT_FRAME_PROPERTIES };

    const worlds = this.getWorlds();
    const edges = rel.edges;

    const props: FrameProperties = {
      reflexive: true,
      symmetric: true,
      transitive: true,
      euclidean: true,
      serial: true,
      functional: true,
    };

    // Reflexive: ∀w. wRw
    for (const w of worlds) {
      if (!edges.has(`${w}->${w}`)) {
        props.reflexive = false;
        break;
      }
    }

    // Symmetric: ∀w,v. wRv → vRw
    for (const edge of edges) {
      const [src, tgt] = edge.split('->');
      if (!edges.has(`${tgt}->${src}`)) {
        props.symmetric = false;
        break;
      }
    }

    // Transitive: ∀w,v,u. wRv ∧ vRu → wRu
    for (const w of worlds) {
      for (const v of this.getSuccessors(modality, w)) {
        for (const u of this.getSuccessors(modality, v)) {
          if (!edges.has(`${w}->${u}`)) {
            props.transitive = false;
            break;
          }
        }
        if (!props.transitive) break;
      }
      if (!props.transitive) break;
    }

    // Euclidean: ∀w,v,u. wRv ∧ wRu → vRu
    for (const w of worlds) {
      const succ = this.getSuccessors(modality, w);
      for (const v of succ) {
        for (const u of succ) {
          if (!edges.has(`${v}->${u}`)) {
            props.euclidean = false;
            break;
          }
        }
        if (!props.euclidean) break;
      }
      if (!props.euclidean) break;
    }

    // Serial: ∀w. ∃v. wRv
    for (const w of worlds) {
      if (this.getSuccessors(modality, w).length === 0) {
        props.serial = false;
        break;
      }
    }

    // Functional: ∀w. ∃!v. wRv (at most one successor)
    for (const w of worlds) {
      if (this.getSuccessors(modality, w).length > 1) {
        props.functional = false;
        break;
      }
    }

    this.properties.set(modality, props);
    return props;
  }

  hasProperty(modality: ModalityIndex, property: keyof FrameProperties): boolean {
    return this.checkProperties(modality)[property];
  }

  // Frame class identification
  getFrameClass(modality: ModalityIndex): string[] {
    const props = this.checkProperties(modality);
    const classes: string[] = ['K'];

    if (props.reflexive) classes.push('T');
    if (props.transitive) classes.push('4');
    if (props.symmetric) classes.push('B');
    if (props.euclidean) classes.push('5');
    if (props.serial) classes.push('D');
    if (props.functional) classes.push('F');

    // Common combinations
    if (props.reflexive && props.transitive) classes.push('S4');
    if (props.reflexive && props.symmetric && props.transitive) classes.push('S5');
    if (props.reflexive && props.euclidean) classes.push('S5'); // equivalent

    return classes;
  }

  // Frame operations
  static disjointUnion(frames: KripkeFrame[]): KripkeFrame {
    const result = new KripkeFrame();
    let worldOffset = 0;

    for (const frame of frames) {
      const worldMap = new Map<World, World>();

      for (const w of frame.getWorlds()) {
        const newWorld = `w${worldOffset++}`;
        worldMap.set(w, newWorld);
        result.addWorld(newWorld);
      }

      for (const modality of frame.getModalities()) {
        for (const [src, tgt] of frame.getAllEdges(modality)) {
          result.addEdge(modality, worldMap.get(src)!, worldMap.get(tgt)!);
        }
      }
    }

    return result;
  }

  generatedSubframe(world: World, modalities?: ModalityIndex[]): KripkeFrame {
    const mods = modalities ?? this.getModalities();
    const reachable = new Set<World>();
    const queue = [world];

    reachable.add(world);

    while (queue.length > 0) {
      const current = queue.shift()!;
      for (const m of mods) {
        for (const succ of this.getSuccessors(m, current)) {
          if (!reachable.has(succ)) {
            reachable.add(succ);
            queue.push(succ);
          }
        }
      }
    }

    const subframe = new KripkeFrame();
    for (const w of reachable) subframe.addWorld(w);
    for (const m of mods) {
      for (const [src, tgt] of this.getAllEdges(m)) {
        if (reachable.has(src) && reachable.has(tgt)) {
          subframe.addEdge(m, src, tgt);
        }
      }
    }

    return subframe;
  }

  // Serialization
  toJSON(): object {
    return {
      worlds: Array.from(this.worlds),
      relations: Array.from(this.relations.entries()).map(([mod, rel]) => ({
        modality: mod,
        edges: Array.from(rel.edges),
      })),
    };
  }

  static fromJSON(json: any): KripkeFrame {
    const frame = new KripkeFrame();
    for (const w of json.worlds) frame.addWorld(w);
    for (const { modality, edges } of json.relations) {
      for (const edge of edges) {
        const [src, tgt] = edge.split('->');
        frame.addEdge(modality, frame.deserializeWorld(src), frame.deserializeWorld(tgt));
      }
    }
    return frame;
  }

  private deserializeWorld(s: string): World {
    // Try to parse as number, otherwise return as string
    const num = Number(s);
    return isNaN(num) ? s : num;
  }

  // Display
  toString(): string {
    const lines: string[] = [];
    lines.push(`Frame with ${this.worlds.size} worlds, ${this.relations.size} modalities`);

    for (const w of this.getWorlds()) {
      lines.push(`  World: ${w}`);
    }

    for (const m of this.getModalities()) {
      const props = this.checkProperties(m);
      const propStr = Object.entries(props)
        .filter(([, v]) => v)
        .map(([k]) => k)
        .join(', ') || 'none';
      lines.push(`  R${m}: ${propStr}`);
      for (const [src, tgt] of this.getAllEdges(m)) {
        lines.push(`    ${src} -> ${tgt}`);
      }
    }

    return lines.join('\n');
  }
}

// Convenience factory functions
export function createFrame(worlds: World[] = []): KripkeFrame {
  const frame = new KripkeFrame();
  frame.addWorlds(worlds);
  return frame;
}

export function createReflexiveFrame(worlds: World[], modalities: ModalityIndex[] = [MODALITY_1]): KripkeFrame {
  const frame = createFrame(worlds);
  for (const m of modalities) {
    for (const w of worlds) frame.addEdge(m, w, w);
  }
  return frame;
}

export function createTransitiveFrame(
  worlds: World[],
  edges: [World, World][],
  modalities: ModalityIndex[] = [MODALITY_1]
): KripkeFrame {
  const frame = createFrame(worlds);
  for (const m of modalities) {
    frame.addEdges(m, edges);
  }
  // Add transitive closure
  for (const m of modalities) {
    let changed = true;
    while (changed) {
      changed = false;
      const currentEdges = frame.getAllEdges(m);
      for (const [w, v] of currentEdges) {
        for (const [v2, u] of currentEdges) {
          if (v === v2 && !frame.hasEdge(m, w, u)) {
            frame.addEdge(m, w, u);
            changed = true;
          }
        }
      }
    }
  }
  return frame;
}

export function createS5Frame(worlds: World[], modalities: ModalityIndex[] = [MODALITY_1]): KripkeFrame {
  const frame = createFrame(worlds);
  for (const m of modalities) {
    // Universal relation: all worlds connected to all worlds
    for (const w of worlds) {
      for (const v of worlds) {
        frame.addEdge(m, w, v);
      }
    }
  }
  return frame;
}

const MODALITY_1 = 1 as ModalityIndex;