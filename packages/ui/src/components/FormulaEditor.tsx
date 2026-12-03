"use client";

import dynamic from "next/dynamic";
import Editor from "@monaco-editor/react";

const Monaco = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => <div>Loading editor...</div>,
});

const DEFAULT_LANGUAGE: any = {
  id: "modal-logic",
  version: "1.0.0",
  name: "Modal Logic",
  aliases: ["modal", "logic"],
  language: "javascript",
  grammar: {
    start: [
      { match: /□/, token: "keyword.modifier" },
      { match: /◇/, token: "keyword.modifier" },
      { match: /↔/, token: "operator" },
      { match: /→/, token: "operator" },
      { match: /∧/, token: "operator" },
      { match: /∨/, token: "operator" },
      { match: /¬/, token: "keyword.negation" },
    ],
  },
};

export function FormulaEditor({
  formula,
  onChange,
  modalities,
}: {
  formula: string;
  onChange: (f: string) => void;
  modalities: number;
}) {
  return (
    <div className="w-full">
      <Editor
        height="200px"
        defaultLanguage={DEFAULT_LANGUAGE}
        defaultValue={formula}
        onChange={(value) => onChange(value ?? "")}
        options={{
          minimap: { enabled: false },
          automaticLayout: true,
          scrollBeyondLastLine: true,
          fontSize: 14,
          fontFamily: "'JetBrains Mono', monospace",
        }}
      />
    </div>
  );
}

export default FormulaEditor;
