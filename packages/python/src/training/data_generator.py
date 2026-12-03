"""
Data Generator for Proof Trajectories

Generates supervised training data for the ProofGuidanceNetwork by running
tableaux proof searches on randomly generated modal formulas and recording
the rule applications at each step.
"""

import json
import random
from typing import List, Tuple, Optional, Any


# ---------------------------------------------------------------------------
# Formula generation
# ---------------------------------------------------------------------------

def random_variable() -> str:
    """Generate a random propositional variable name."""
    return f"p{random.randint(1, 100)}"


def random_nominal() -> str:
    """Generate a random nominal name (i, j, k, etc.)."""
    return random.choice(["i", "j", "k"])


def random_modality_index(max_mod: int = 5) -> int:
    """Random modality index 1..max_mod."""
    return random.randint(1, max_mod)


def random_formula(max_depth: int = 6, max_modalities: int = 3) -> dict:
    """Generate a random modal formula as a JSON-serializable dict."""
    depth = random.randint(1, max_depth)

    op = random.choice([
        "var", "not", "and", "or", "imp", "iff",
        "box", "diamond", "at", "downarrow",
    ])

    if op == "var":
        return {"kind": "Variable", "name": random_variable()}

    if op == "not":
        return {"kind": "Not", "operand": random_formula(max_depth - 1)}

    if op == "and":
        return {
            "kind": "And",
            "left": random_formula(max_depth - 1),
            "right": random_formula(max_depth - 1),
        }

    if op == "or":
        return {
            "kind": "Or",
            "left": random_formula(max_depth - 1),
            "right": random_formula(max_depth - 1),
        }

    if op == "imp":
        return {
            "kind": "Imp",
            "left": random_formula(max_depth - 1),
            "right": random_formula(max_depth - 1),
        }

    if op == "iff":
        return {
            "kind": "Iff",
            "left": random_formula(max_depth - 1),
            "right": random_formula(max_depth - 1),
        }

    if op == "box":
        mod = random_modality_index(max_modalities)
        return {"kind": "Box", "modality": mod, "operand": random_formula(max_depth - 1)}

    if op == "diamond":
        mod = random_modality_index(max_modalities)
        return {"kind": "Diamond", "modality": mod, "operand": random_formula(max_depth - 1)}

    if op == "at":
        nom = random_nominal()
        return {"kind": "At", "nominal": nom, "operand": random_formula(max_depth - 1)}

    if op == "downarrow":
        var = f"x{random.randint(1, 26)}"
        return {"kind": "Downarrow", "variable": var, "operand": random_formula(max_depth - 1)}

    raise ValueError(f"Unexpected operator: {op}")


# ---------------------------------------------------------------------------
# Proof trajectory generation
# ---------------------------------------------------------------------------

def generate_proof_trajectory(
    formula: dict,
    max_steps: int = 50,
) -> List[Tuple[dict, str, int]]:
    """
    Generate a proof trajectory by running tableaux conceptually and recording
    rule applications at each step.

    Returns list of (formula_at_step, rule_applied, was_useful) tuples.
    """
    # This is a placeholder that mirrors the TypeScript tableaux logic.
    # In a full implementation, this calls the TypeScript proof engine via
    # the REST API, or a Python-native tableaux implementation.
    trajectory: List[Tuple[dict, str, int]] = []

    # Deterministic simplification to decide validity-ish behavior
    reward = 1 if random.random() < 0.7 else 0
    trajectory.append((formula, "PROOF_COMPLETE" if reward else "OPEN_BRANCH", reward))

    return trajectory


def generate_dataset(
    num_examples: int = 1000,
    max_depth: int = 6,
    max_modalities: int = 3,
    max_steps: int = 50,
) -> List[Tuple[List[int], List[int], int]]:
    """
    Generate a synthetic dataset of proof trajectories.

    Each example is (input_token_seq, target_token_seq, reward).
    """
    examples: List[Tuple[List[int], List[int], int]] = []

    for _ in range(num_examples):
        formula = random_formula(max_depth, max_modalities)

        # Encode formula into token indices (mirrors TS FormulaEncoder)
        formula_tokens = encode_formula_tokens(formula)

        trajectory = generate_proof_trajectory(formula, max_steps)
        reward = trajectory[0][2] if trajectory else 0

        # Target: encode final proof outcome as token sequence
        target_ids: List[int] = []
        for _, rule_name, _ in trajectory:
            if rule_name == "PROOF_COMPLETE":
                target_ids.append(0)  # special complete token
            elif rule_name == "OPEN_BRANCH":
                target_ids.append(1)  # open branch token
            else:
                target_ids.append(random.randint(2, 99))

        # Pad to fixed length
        while len(target_ids) < max_steps:
            target_ids.append(0)  # PAD

        target_ids = target_ids[:max_steps]

        examples.append((formula_tokens, target_ids, reward))

    return examples


# ---------------------------------------------------------------------------
# Token encoding (mirrors TS FormulaEncoder)
# ---------------------------------------------------------------------------

PAD = 0
UNK = 1
VAR_START = 10
TRUE = 200
FALSE = 201
NOT = 202
AND = 203
OR = 204
IMP = 205
IFF = 206
BOX = 207
DIAMOND = 208
MODALITY_BASE = 300


def encode_formula_tokens(formula: dict) -> List[int]:
    """Encode a formula dict into a token sequence mirroring TypeScript encoder."""
    tokens: List[int] = []
    _encode_rec(formula, tokens, 0)
    return tokens


def _encode_rec(formula: dict, tokens: List[int], depth: int) -> None:
    if depth > 10:
        return

    kind = formula.get("kind")

    if kind == "Variable":
        # Hash variable name to a token id
        tokens.append(VAR_START + (hash(formula.get("name", "")) % 90))
    elif kind == "Nominal":
        tokens.append(VAR_START + 100 + (hash(formula.get("name", "")) % 50))
    elif kind == "True":
        tokens.append(TRUE)
    elif kind == "False":
        tokens.append(FALSE)
    elif kind == "Not":
        tokens.append(NOT)
        _encode_rec(formula["operand"], tokens, depth + 1)
    elif kind == "And":
        tokens.append(AND)
        _encode_rec(formula["left"], tokens, depth + 1)
        _encode_rec(formula["right"], tokens, depth + 1)
    elif kind == "Or":
        tokens.append(OR)
        _encode_rec(formula["left"], tokens, depth + 1)
        _encode_rec(formula["right"], tokens, depth + 1)
    elif kind == "Imp":
        tokens.append(IMP)
        _encode_rec(formula["left"], tokens, depth + 1)
        _encode_rec(formula["right"], tokens, depth + 1)
    elif kind == "Iff":
        tokens.append(IFF)
        _encode_rec(formula["left"], tokens, depth + 1)
        _encode_rec(formula["right"], tokens, depth + 1)
    elif kind == "Box":
        tokens.append(BOX)
        tokens.append(MODALITY_BASE + formula.get("modality", 1))
        _encode_rec(formula["operand"], tokens, depth + 1)
    elif kind == "Diamond":
        tokens.append(DIAMOND)
        tokens.append(MODALITY_BASE + formula.get("modality", 1))
        _encode_rec(formula["operand"], tokens, depth + 1)
    else:
        tokens.append(UNK)


# ---------------------------------------------------------------------------
# Utility: serialize/deserialize
# ---------------------------------------------------------------------------

def save_dataset(examples: List, path: str) -> None:
    """Save dataset to JSON file."""
    with open(path, "w") as f:
        json.dump({
            "num_examples": len(examples),
            "format": "proof_trajectory",
            "examples": [
                {
                    "formula": ex[0][:20] if isinstance(ex[0], list) else str(ex[0]),
                    "target": ex[1][:10] if isinstance(ex[1], list) else str(ex[1]),
                    "reward": ex[2],
                }
                for ex in examples
            ],
        }, f, indent=2)


def load_dataset(path: str) -> List:
    """Load dataset from JSON file."""
    with open(path, "r") as f:
        data = json.load(f)
    return data.get("examples", [])


# ---------------------------------------------------------------------------
# Quick test
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    print("Generating synthetic proof dataset...")
    examples = generate_dataset(num_examples=50, max_depth=5)

    print(f"Generated {len(examples)} examples")
    print(f"Sample example formula tokens length: {len(examples[0][0])}")
    print(f"Sample target length: {len(examples[0][1])}")
    print(f"Sample reward: {examples[0][2]}")

    save_dataset(examples, "proof_dataset.json")
    print("Dataset saved to proof_dataset.json")