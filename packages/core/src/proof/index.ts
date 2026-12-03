/**
 * Proof Module - Tableaux and Sequent Calculi
 */

export { prove as proveTableaux, buildTableaux, TableauxProof, TableauxRuleSet, DEFAULT_RULES, S4_RULES, S5_RULES, formatProof } from './Tableaux.js';
export { proveSequent, SequentProof, formatSequentProof } from './Sequent.js';