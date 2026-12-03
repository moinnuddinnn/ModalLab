"use client";

import { useState } from "react";
import FormulaEditor from "@/components/FormulaEditor";
import ProofTree from "@/components/ProofTree";
import KripkeGraph from "@/components/KripkeGraph";
import { useStore } from "@/store/useStore";
import { ProofNode } from "@/components/ProofTree";

export default function ProverPage() {
  const { formula, setFormula, result, setResult, neuralGuidance, setNeuralGuidance, modalities, setModalities, frameClass, setFrameClass, loading, setLoading } = useStore();
  const [runCount, setRunCount] = useState(0);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const response = await fetch("http://localhost:8000/api/prove", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          formula,
          modalities,
          frame_class: frameClass,
          max_depth: 50,
          neural_guidance: neuralGuidance,
        }),
      });
      const data = await response.json();
      setResult(data as any);
      setRunCount((c) => c + 1);
    } catch (err) {
      console.error("Proof failed:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleEncode = async () => {
    try {
      const response = await fetch("http://localhost:8000/api/encode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ formula }),
      });
      const data = await response.json();
      console.log("Encoded tokens:", data.tokens);
    } catch (err) {
      console.error("Encode failed:", err);
    }
  };

  const frame = {
    worlds: ["w0", "w1", "w2"],
    edges: [
      ["w0", "w1", 1],
      ["w1", "w2", 1],
      ["w0", "w2", 2],
    ],
  };

  const proofRoot: ProofNode | null = result ? {
    prefix: "w",
    formula,
    signed: false,
    closed: result.valid,
    children: result.steps.map((s: any) => ({
      prefix: s.prefix,
      formula: s.formula,
      signed: s.signed,
      rule: s.rule,
      closed: s.closed,
    })),
  } : null;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-bold mb-2">Modal Logic Prover</h1>
          <p className="text-muted-foreground mb-4">
            Enter a modal formula and run the tableaux prover to check validity and generate countermodels.
          </p>
          <form onSubmit={handleRun} className="space-y-4">
            <div>
              <FormulaEditor formula={formula} onChange={setFormula} modalities={modalities} />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={neuralGuidance} onChange={(e) => setNeuralGuidance(e.target.checked)} />
                Neural guidance
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <span>Frame class</span>
                <select
                  value={frameClass}
                  onChange={(e) => setFrameClass(e.target.value as any)}
                  className="border border-input bg-background p-1 rounded"
                >
                  <option value="K">K</option>
                  <option value="T">T</option>
                  <option value="S4">S4</option>
                  <option value="S5">S5</option>
                  <option value="Custom">Custom</option>
                </select>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <span>Modalities</span>
                <select
                  value={modalities}
                  onChange={(e) => setModalities(parseInt(e.target.value))}
                  className="border border-input bg-background p-1 rounded"
                >
                  {[1, 2, 3, 4, 5].map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </label>
              <button
                type="submit"
                disabled={loading}
                className="bg-primary px-4 py-2 rounded hover:bg-primary/90 disabled:opacity-50"
              >
                {loading ? "Proving..." : "Run Prover"}
              </button>
            </div>
            <button type="button" onClick={handleEncode} className="text-sm text-primary hover:underline">
              Encode for Neural Network
            </button>
          </form>
        </div>

        <div className="w-full max-w-md space-y-4">
          <div className="bg-card p-4 rounded border border-border">
            <h3 className="font-semibold mb-2">Kripke Frame</h3>
            <KripkeGraph frame={frame} modalities={modalities} frameClass={frameClass} />
          </div>
        </div>
      </div>

      {result && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <h2 className="text-xl font-semibold mb-2">Proof Tree</h2>
            <ProofTree root={proofRoot} />
          </div>
          <div className="space-y-4">
            <div className="bg-card p-4 rounded border border-border">
              <h3 className="font-semibold mb-2">Result</h3>
              <p className={result.valid ? "text-green-600" : "text-red-600"}>
                {result.valid ? "VALID" : "NOT VALID"}
              </p>
              <p className="text-sm text-muted-foreground">{result.countermodels.length} countermodel(s) found</p>
            </div>
            <div className="bg-card p-4 rounded border border-border">
              <h3 className="font-semibold mb-2">Statistics</h3>
              <div className="space-y-2 text-sm">
                <p>Nodes expanded: <span className="font-mono">{result.stats?.nodesExpanded ?? "-"}</span></p>
                <p>Branches explored: <span className="font-mono">{result.stats?.branchesExplored ?? "-"}</span></p>
                <p>Max depth: <span className="font-mono">{result.stats?.maxDepth ?? "-"}</span></p>
              </div>
            </div>
            {result.countermodels && result.countermodels.length > 0 && (
              <div className="bg-card p-4 rounded border border-border">
                <h3 className="font-semibold mb-2">Countermodels</h3>
                <pre className="text-xs font-mono overflow-auto">
                  {JSON.stringify(result.countermodels, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
