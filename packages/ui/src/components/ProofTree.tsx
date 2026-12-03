"use client";

import { useState } from "react";

export interface ProofNode {
  prefix: string;
  formula: string;
  signed: boolean;
  rule?: string;
  closed?: boolean;
  closeReason?: string;
  children?: ProofNode[];
}

export function ProofTree({ root }: { root: ProofNode }) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const toggleNode = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const renderNode = (node: ProofNode, id: string): React.ReactNode => {
    const isCollapsed = collapsed.has(id);
    const sign = node.signed ? "T" : "F";
    const className = node.closed
      ? "closed"
      : node.signed
        ? "open"
        : "open";

    return (
      <div key={id} className={`proof-tree ${className}`}>
        <div
          style={{ cursor: "pointer", padding: "2px 4px" }}
          onClick={() => toggleNode(id)}
        >
          <span className="prefix">[{node.prefix}] </span>
          <span>{sign} </span>
          <span>{node.formula}</span>
          {node.rule ? <span className="rule"> ({node.rule})</span> : null}
          {node.closed ? (
            <span className="rule"> ✗{node.closeReason ? ` (${node.closeReason})` : ""}</span>
          ) : null}
        </div>
        {!isCollapsed && node.children?.map((child, i) => renderNode(child, `${id}-${i}`))}
      </div>
    );
  };

  return (
    <div className="proof-tree">
      {root ? renderNode(root, "root") : "No proof"}
    </div>
  );
}

export default ProofTree;