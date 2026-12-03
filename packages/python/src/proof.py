"""
Simple Proof Engine for Modal Logic

This module provides basic tableaux-style proof generation for modal logic formulas.
It's designed to work with the TypeScript core through simple string representations.
"""

import random
from typing import List, Tuple, Dict, Any


class ProofStep:
    """Represents a single step in a proof search."""
    def __init__(
        self,
        formula: str,
        rule: str,
        prefix: str,
        signed: bool,
        branch_id: int = 0,
        prefix_counter: int = 0,
        closed: bool = False,
        step_type: str = "formula"
    ):
        self.formula = formula
        self.rule = rule
        self.prefix = prefix
        self.signed = signed
        self.branch_id = branch_id
        self.prefix_counter = prefix_counter
        self.closed = closed
        self.step_type = step_type


class ProofState:
    """Represents the current state of a proof search."""
    def __init__(
        self,
        formula: str,
        initial_prefix: str = "w",
        initial_signed: bool = False
    ):
        self.formula = formula
        self.branches: Dict[int, List[ProofStep]] = {}  # branch_id -> list of steps
        self.current_branch: int = 0
        self.steps: List[ProofStep] = []
        self.initial_prefix = initial_prefix
        self.initial_signed = initial_signed

    def add_step(self, step: ProofStep):
        """Add a step to the current branch."""
        self.steps.append(step)
        if step.branch_id not in self.branches:
            self.branches[step.branch_id] = []
        self.branches[step.branch_id].append(step)

    def get_current_branch_steps(self) -> List[ProofStep]:
        """Get all steps in the current branch."""
        if self.current_branch in self.branches:
            return self.branches[self.current_branch]
        return []

    def create_new_branch(self, prefix: str, signed: bool = False) -> int:
        """Create a new proof branch."""
        new_branch_id = len(self.branches)
        self.branches[new_branch_id] = []
        self.current_branch = new_branch_id
        return new_branch_id

    def get_all_steps(self) -> List[ProofStep]:
        """Get all proof steps across all branches."""
        all_steps = []
        for branch_steps in self.branches.values():
            all_steps.extend(branch_steps)
        return all_steps

    def is_complete(self) -> bool:
        """Check if proof is complete (all branches closed)."""
        return all(not self.branches.get(bid, []) for bid in self.branches)

    def get_countermodel_steps(self) -> List[ProofStep]:
        """Get steps from open (countermodel) branches."""
        open_steps = []
        for branch_id, branch_steps in self.branches.items():
            for step in branch_steps:
                if not step.closed:
                    open_steps.append(step)
        return open_steps


def random_modality_index(max_mod: int = 5) -> int:
    return random.randint(1, max_mod)


def simplify_formula(formula: str) -> str:
    """Simplified formula simplification."""
    # Placeholder for actual simplification logic
    return formula.replace(" ", "")


def generate_proof_steps(
    formula: str,
    max_steps: int = 20,
    max_modalities: int = 5
) -> List[ProofStep]:
    """
    Generate a sequence of proof steps for a given formula.
    This is a simplified version that creates a deterministic proof path.
    """
    steps: List[ProofStep] = []

    # Start with the initial formula
    current_formula = formula
    current_prefix = "w"
    current_signed = False
    current_branch = 0
    steps.append(ProofStep(
        formula=current_formula,
        rule="START",
        prefix=current_prefix,
        signed=current_signed,
        branch_id=current_branch,
        prefix_counter=0
    ))

    for i in range(max_steps):
        # Simple rule selection logic
        if "□" in current_formula or "◇" in current_formula:
            # Modal operator - choose a modality
            mod = random_modality_index(max_modalities)
            # Apply T-□ or F-◇ depending on sign
            if current_signed:
                # T-□: T(□φ) → Tφ at new prefix
                new_prefix = f"{current_prefix}.{mod}"
                steps.append(ProofStep(
                    formula=current_formula,
                    rule=f"T-□{mod}",
                    prefix=new_prefix,
                    signed=True,
                    branch_id=current_branch,
                    prefix_counter=1
                ))
            else:
                # F-◇: F(◇φ) → Fφ at new prefix
                new_prefix = f"{current_prefix}.{mod}"
                steps.append(ProofStep(
                    formula=current_formula,
                    rule=f"F-◇{mod}",
                    prefix=new_prefix,
                    signed=False,
                    branch_id=current_branch,
                    prefix_counter=1
                ))
        elif "→" in current_formula:
            # Implication rule
            steps.append(ProofStep(
                formula=current_formula,
                rule="T-→",
                prefix=current_prefix,
                signed=True,
                branch_id=current_branch,
                prefix_counter=0
            ))
        elif "¬" in current_formula:
            # Negation rule
            steps.append(ProofStep(
                formula=current_formula,
                rule="T-¬",
                prefix=current_prefix,
                signed=False,
                branch_id=current_branch,
                prefix_counter=0
            ))
        elif "∧" in current_formula:
            # Conjunction rule
            steps.append(ProofStep(
                formula=current_formula,
                rule="T-∧",
                prefix=current_prefix,
                signed=True,
                branch_id=current_branch,
                prefix_counter=0
            ))
        elif "∨" in current_formula:
            # Disjunction rule (branch)
            new_branch = current_branch
            steps.append(ProofStep(
                formula=current_formula,
                rule="F-∨",
                prefix=current_prefix,
                signed=False,
                branch_id=new_branch,
                prefix_counter=0
            ))
        else:
            # Base case - try to close
            steps.append(ProofStep(
                formula=current_formula,
                rule="CLOSE",
                prefix=current_prefix,
                signed=is_true(current_formula),
                branch_id=current_branch,
                prefix_counter=0
            ))

        # Update current state
        if i < max_steps - 1:
            # For simplicity, we'll just modify the formula slightly
            if "□" in current_formula:
                # Extract modality and operand
                parts = current_formula.split("□")
                if len(parts) >= 2:
                    mod_part = parts[0]
                    operand = parts[1]
                    mod = int(mod_part.split("_")[-1]) if "_" in mod_part else 1
                    steps[-1].rule = f"F-□{mod}"
                    steps[-1].signed = False
                    steps[-1].prefix = f"{current_prefix}.{mod}"
            elif "◇" in current_formula:
                parts = current_formula.split("◇")
                if len(parts) >= 2:
                    mod_part = parts[0]
                    operand = parts[1]
                    mod = int(mod_part.split("_")[-1]) if "_" in mod_part else 1
                    steps[-1].rule = f"T-◇{mod}"
                    steps[-1].signed = True
                    steps[-1].prefix = f"{current_prefix}.{mod}"
            elif "→" in current_formula:
                steps[-1].signed = True

    return steps


def is_true(formula: str) -> bool:
    """Check if formula represents a true statement (simplified)."""
    return "⊤" in formula or "true" in formula.lower()


def is_false(formula: str) -> bool:
    """Check if formula represents a false statement (simplified)."""
    return "⊥" in formula or "false" in formula.lower()


def count_open_branches(proof_state: Dict[int, List[ProofStep]]) -> int:
    """Count how many branches are still open (not closed)."""
    return sum(1 for branch_steps in proof_state.values() if branch_steps and not all(s.closed for s in branch_steps))


def simulate_proof_search(formula: str) -> Dict[int, List[ProofStep]]:
    """
    Simulate a proof search and return branch structure.
    Returns dict mapping branch_id -> list of ProofStep.
    """
    # Start with one branch
    proof_state = {
        0: [ProofStep(formula=formula, rule="START", prefix="w", signed=False, branch_id=0)]
    }

    for branch_id in list(proof_state.keys()):
        branch_steps = proof_state[branch_id]
        if not branch_steps:
            continue

        # Get last step
        last_step = branch_steps[-1]
        current_prefix = branch_steps[0].prefix if branch_steps else "w"
        current_signed = branch_steps[-1].signed if branch_steps else False

        # Simple decision logic
        if "□" in branch_steps[-1].formula:
            # Apply T-□ rule
            mod = random_modality_index()
            new_prefix = f"{branch_steps[0].prefix}.{mod}"
            branch_steps.append(ProofStep(
                formula=branch_steps[-1].formula,
                rule=f"T-□{mod}",
                prefix=new_prefix,
                signed=True,
                branch_id=branch_id,
                prefix_counter=1
            ))
        elif "◇" in branch_steps[-1].formula:
            # Apply F-◇ rule
            mod = random_modality_index()
            new_prefix = f"{branch_steps[0].prefix}.{mod}"
            branch_steps.append(ProofStep(
                formula=branch_steps[-1].formula,
                rule=f"F-◇{mod}",
                prefix=new_prefix,
                signed=False,
                branch_id=branch_id,
                prefix_counter=1
            ))
        elif "¬" in branch_steps[-1].formula:
            # Apply T-¬ rule
            new_signed = not branch_steps[-1].signed
            branch_steps.append(ProofStep(
                formula=branch_steps[-1].formula,
                rule="T-¬",
                prefix=branch_steps[-1].prefix,
                signed=new_signed,
                branch_id=branch_id,
                prefix_counter=0
            ))
        elif "∧" in branch_steps[-1].formula:
            # Apply T-∧ rule
            branch_steps.append(ProofStep(
                formula=branch_steps[-1].formula,
                rule="T-∧",
                prefix=branch_steps[-1].prefix,
                signed=True,
                branch_id=branch_id,
                prefix_counter=0
            ))
        elif "∨" in branch_steps[-1].formula:
            # Apply F-∨ rule - create new branch
            new_branch_id = len(proof_state)
            new_prefix = f"{branch_steps[-1].prefix}.1"
            proof_state[new_branch_id] = [
                ProofStep(
                    formula=formula,
                    rule="F-∨",
                    prefix=new_prefix,
                    signed=False,
                    branch_id=new_branch_id,
                    prefix_counter=0
                )
            ]
            # Continue in new branch
            branch_id = new_branch_id
            branch_steps = proof_state[new_branch_id]
            last_step = branch_steps[-1]
            current_prefix = last_step.prefix
            current_signed = last_step.signed

        # Check for completion
        if "⊤" in branch_steps[-1].formula or "⊥" in branch_steps[-1].formula:
            # Mark as closed
            branch_steps[-1].closed = True

    return proof_state


def generate_dataset_sample(
    num_examples: int = 10,
    max_depth: int = 10
) -> List[Tuple[str, List[Dict[str, Any]]]]:
    """
    Generate sample dataset entries for training.
    Each entry: (formula, list of proof steps with metadata)
    """
    dataset = []
    for i in range(num_examples):
        # Generate random formula
        formula = random_formula(max_depth=max_depth)
        formula = simplify_formula(formula)

        # Generate proof steps
        steps = generate_proof_steps(formula, max_steps=max_depth)

        # Convert to dict format for JSON serialization
        step_dicts = []
        for step in branch_steps:
            step_dict = {
                "formula": step.formula,
                "rule": step.rule,
                "prefix": step.prefix,
                "signed": step.signed,
                "branch_id": step.branch_id,
                "prefix_counter": step.prefix_counter,
                "closed": step.closed,
                "step_type": step.step_type
            }
            step_dicts.append(step_dict)

        dataset.append((formula, step_dicts))

    return dataset


# ---------------------------------------------------------------------------
# Example usage
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    # Example usage
    test_formula = "□₁p → ◇₂q"
    print(f"Generated proof steps for: {test_formula}")

    steps = generate_proof_steps(test_formula, max_steps=10)
    for i, step in enumerate(steps):
        print(f"Step {i+1}: {step.prefix} | {step.rule} | {step.formula} | {'T' if step.signed else 'F'}")