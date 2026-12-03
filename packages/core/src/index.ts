/**
 * Main entry point for the core logic engine.
 * Re-exports syntax, semantics, and proof modules for external consumption.
 */

export { parse, parseSafe, prettyPrint, toUnicode, toAscii, toLatex, simplify, formulaEquals } from './syntax/index.js';
export {
  KripkeFrame,
  KripkeModel,
  FrameProperties,
  createFrame,
  createReflexiveFrame,
  createTransitiveFrame,
  createS5Frame,
} from './semantics/index.js';
export { proveTableaux, buildTableaux, TableauxProof, proveSequent, SequentProof, formatSequentProof, formatProof } from './proof/index.js';
export { ProofStateEncoding, ProofStateEncoder, TrainingExample, BatchData, collateBatch } from './neural/index.js';