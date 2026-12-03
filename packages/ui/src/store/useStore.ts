import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface ExperimentState {
  formula: string;
  setFormula: (f: string) => void;
  result: ProofResult | null;
  setResult: (r: ProofResult | null) => void;
  neuralGuidance: boolean;
  setNeuralGuidance: (v: boolean) => void;
  frameClass: "K" | "T" | "S4" | "S5" | "Custom";
  setFrameClass: (v: ExperimentState["frameClass"]) => void;
  modalities: number;
  setModalities: (n: number) => void;
  maxDepth: number;
  setMaxDepth: (n: number) => void;
  loading: boolean;
  setLoading: (v: boolean) => void;
}

export interface ProofResult {
  valid: boolean;
  steps: Array<{
    step: number;
    rule: string;
    formula: string;
    branch_id: number;
    prefix: string;
    signed: boolean;
    closed: boolean;
  }>;
  countermodels: Array<any>;
  stats: { nodesExpanded: number; branchesExplored: number; maxDepth: number };
}

export const useStore = create<ExperimentState>()(
  persist(
    (set) => ({
      formula: "",
      setFormula: (f: string) => set({ formula: f }),
      result: null,
      setResult: (r: ProofResult | null) => set({ result: r }),
      neuralGuidance: false,
      setNeuralGuidance: (v: boolean) => set({ neuralGuidance: v }),
      frameClass: "K",
      setFrameClass: (v) => set({ frameClass: v }),
      modalities: 2,
      setModalities: (n: number) => set({ modalities: n }),
      maxDepth: 50,
      setMaxDepth: (n: number) => set({ maxDepth: n }),
      loading: false,
      setLoading: (v: boolean) => set({ loading: v }),
    }),
    { name: "modal-lab-storage" }
  )
);