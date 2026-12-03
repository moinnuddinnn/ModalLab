"use client";

import React, { useEffect, useRef, useCallback } from "react";
import cytoscape from "cytoscape";
import coseBilkent from "cytoscape-cose-bilkent";
import { useStore } from "@/store/useStore";

cytoscape.use(coseBilkent);

const MODALITY_COLORS = {
  1: "#3b82f6", // blue
  2: "#10b981", // green
  3: "#8b5cf6", // purple
  4: "#f59e0b", // amber
  5: "#ef4444", // red
};

export function KripkeGraph({
  frame,
  modalities,
  frameClass,
}: {
  frame?: any;
  modalities?: number;
  frameClass?: string;
}) {
  const cyRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const cy = cytoscape({
      container: containerRef.current,
      elements: [],
      style: [
        {
          selector: "node",
          style: {
            label: "data(label)",
            "background-color": MODALITY_COLORS[1],
            width: 40,
            height: 40,
            color: "#fff",
            "font-size": 12,
            "text-valign": "center",
            "text-halign": "center",
          },
        },
        ...Object.entries(MODALITY_COLORS).map(([mod, color]) => ({
          selector: `edge[modality="${mod}"]`,
          style: {
            "width": 3,
            "line-color": color,
            "target-arrow-color": color,
            "target-arrow-shape": "triangle",
            "curve-style": "bezier",
          },
        })),
        {
          selector: "node:selected",
          style: {
            "border-color": "#333",
            "border-width": 2,
          },
        },
      ],
    });

    cyRef.current = cy;

    return () => {
      cy.destroy();
      cyRef.current = null;
    };
  }, []);

  // Update elements when frame changes
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;

    cy.elements().remove();

    if (!frame) return;

    // Add worlds as nodes
    if (frame.worlds) {
      frame.worlds.forEach((w: any) => {
        cy.add({
          group: "nodes",
          data: { id: String(w), label: String(w) },
        });
      });
    }

    // Add edges for each modality
    if (frame.edges) {
      frame.edges.forEach((e: any) => {
        const mod = e[2] || 1;
        cy.add({
          group: "edges",
          data: {
            id: `e-${e[0]}-${e[1]}-${mod}`,
            source: String(e[0]),
            target: String(e[1]),
            modality: String(mod),
            label: `R${mod}`,
          },
        });
      });
    }

    // Run layout
    cy.layout({
      name: "cose-bilkent",
      animate: false,
    }).run();
  }, [frame, modalities]);

  return (
    <div className="kripke-graph-container">
      <div ref={containerRef} />
    </div>
  );
}

export default KripkeGraph;