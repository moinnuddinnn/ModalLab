"""
Training Module for Proof Guidance Network

Runs training on the generated proof dataset.
"""

import torch
import torch.nn as nn
import torch.optim as optim
from torch.utils.data import DataLoader
from .proof_net import ProofNetTransformer, ProofNetConfig, ProofNetDataset
from .data_generator import generate_dataset, load_dataset
import os
import json
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

def train_model(
    config: ProofNetConfig,
    dataset_path: str = "proof_dataset.json",
    epochs: int = 10,
    batch_size: int = 32,
    lr: float = 3e-4,
    weight_decay: float = 1e-5,
) -> ProofNetTransformer:
    """Train the ProofNet model."""
    logger.info("Loading dataset...")
    dataset = ProofNetDataset.load_dataset(dataset_path)
    logger.info(f"Loaded {len(dataset)} examples")

    # Create DataLoader
    loader = DataLoader(
        dataset,
        batch_size=batch_size,
        shuffle=True,
        num_workers=2,
        pin_memory=True
    )

    # Initialize model
    logger.info("Creating model...")
    model = ProofNetTransformer(config)
    logger.info(f"Model created with {config.embed_dim}d embeddings")

    # Set up optimizer
    optimizer = optim.AdamW(
        model.parameters(),
        lr=lr,
        weight_decay=weight_decay
    )

    # Training loop
    criterion_policy = nn.CrossEntropyLoss()
    criterion_value = nn.MSELoss()

    for epoch in range(epochs):
        model.train()
        total_loss = 0
        for batch_idx, (inputs, targets, rewards) in enumerate(loader):
            inputs = inputs.cuda()
            targets = targets.cuda()
            rewards = rewards.cuda()

            # Forward pass
            policy_logits, value_pred = model(inputs, targets)

            # Calculate losses
            policy_loss = criterion_policy(
                policy_logits.view(-1, policy_logits.size(-1)),
                targets.view(-1)
            )
            value_loss = criterion_value(
                value_pred.squeeze(-1),
                rewards
            )
            total_loss = policy_loss + value_loss

            # Backward pass
            optimizer.zero_grad()
            total_loss.backward()
            optimizer.step()

            logger.info(
                f"Epoch {epoch+1}/{epochs} | Batch {batch_idx+1} | "
                f"Loss: {total_loss.item():.4f} | Policy: {policy_loss.item():.4f} | "
                f"Value: {value_loss.item():.4f}"
            )

        logger.info(f"Epoch {epoch+1} completed. Total Loss: {total_loss.item():.4f}")

    logger.info("Training completed successfully")
    return model


def main():
    """Main training entry point."""
    config = ProofNetConfig()
    model = train_model(
        config=config,
        dataset_path="proof_dataset.json",
        epochs=5,
        batch_size=16,
        lr=3e-4,
    )

    # Save model
    torch.save(model.state_dict(), "proofnet_model.pt")
    logger.info("Model saved to proofnet_model.pt")


if __name__ == "__main__":
    main()