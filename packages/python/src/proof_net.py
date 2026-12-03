"""
Proof Guidance Network for Multi-modal Modal Logic

A Transformer-based encoder-decoder network that predicts the next rule
application in a tableaux proof search, conditioning on the current formula
and proof state.
"""

import torch
import torch.nn as nn
import torch.nn.functional as F
from torch.utils.data import Dataset, DataLoader
from dataclasses import dataclass
from typing import List, Optional, Tuple
import numpy as np


# ---------------------------------------------------------------------------
# Token encoding (mirrors the TS FormulaEncoder for compatibility)
# ---------------------------------------------------------------------------

MODALITY_OFFSET = 1000
SYMBOL_OFFSET = 2000

@dataclass
class ProofNetConfig:
    """Model hyperparameters."""
    # Core dimensions
    embed_dim: int = 256
    num_heads: int = 4
    num_layers: int = 3

    # Vocabulary
    vocab_size: int = 3000  # Must match encoder output dimension
    modality_vocab_size: int = 10  # □_1, □_2, ..., ◇_1, ◇_2, ...
    max_formula_depth: int = 10
    max_prefix_len: int = 20

    # Architecture
    ff_dim: int = 512  # Feed-forward inner dimension
    dropout: float = 0.1

    # Training
    max_proof_len: int = 50
    lr: float = 3e-4
    weight_decay: float = 1e-5


class SymbolEmbedding(nn.Module):
    """Embedding layer for formula proof symbols."""

    def __init__(self, vocab_size: int, embed_dim: int):
        super().__init__()
        self.embedding = nn.Embedding(vocab_size, embed_dim)
        self.embed_dim = embed_dim

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.embedding(x)


class PositionalEncoding(nn.Module):
    """Sinusoidal positional encoding."""

    def __init__(self, embed_dim: int, max_len: int = 5000, dropout: float = 0.1):
        super().__init__()
        self.dropout = nn.Dropout(dropout)

        position = torch.arange(max_len).unsqueeze(1).float()
        div_term = torch.exp(
            torch.arange(0, embed_dim, 2).float()
            * (-np.log(10000.0) / embed_dim)
        )
        pe = torch.zeros(max_len, embed_dim)
        pe[:, 0::2] = torch.sin(position * div_term)
        pe[:, 1::2] = torch.cos(position * div_term)
        pe = pe.unsqueeze(0)  # [1, max_len, embed_dim]
        self.register_buffer("pe", pe)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        # x: [batch, seq_len, embed_dim]
        seq_len = x.size(1)
        x = x + self.pe[:, :seq_len, :]
        return self.dropout(x)


class ProofNetTransformer(nn.Module):
    """Transformer model for proof guidance."""

    def __init__(self, config: ProofNetConfig):
        super().__init__()
        self.config = config
        self.embed_dim = config.embed_dim

        # Input embeddings
        self.symbol_emb = SymbolEmbedding(config.vocab_size, config.embed_dim)
        self.pos_enc = PositionalEncoding(config.embed_dim, dropout=config.dropout)

        # Transformer encoder-decoder
        encoder_layer = nn.TransformerEncoderLayer(
            d_model=config.embed_dim,
            nhead=config.num_heads,
            dim_feedforward=config.ff_dim,
            dropout=config.dropout,
            batch_first=True,
        )
        decoder_layer = nn.TransformerDecoderLayer(
            d_model=config.embed_dim,
            nhead=config.num_heads,
            dim_feedforward=config.ff_dim,
            dropout=config.dropout,
            batch_first=True,
        )

        self.transformer_encoder = nn.TransformerEncoder(
            encoder_layer, num_layers=config.num_layers
        )
        self.transformer_decoder = nn.TransformerDecoder(
            decoder_layer, num_layers=config.num_layers
        )

        # Heads
        self.policy_head = nn.Linear(config.embed_dim, config.modality_vocab_size * 2 + 50)
        # 2 policy choices per modality (T/F) + ~50 rule actions

        self.value_head = nn.Linear(config.embed_dim, 1)

    def forward(
        self,
        input_ids: torch.Tensor,  # [batch, seq_len]
        target_ids: Optional[torch.Tensor] = None,  # [batch, tgt_len] for training
    ) -> Tuple[torch.Tensor, torch.Tensor]:
        """
        Returns:
            policy_logits: [batch, seq_len, policy_vocab_size]
            value: [batch, 1] proof success probability
        """
        # Embed symbols
        x = self.symbol_emb(input_ids)  # [batch, seq_len, embed_dim]
        x = self.pos_enc(x)

        # Encode with transformer encoder
        memory = self.transformer_encoder(x)  # [batch, seq_len, embed_dim]

        # Decode with transformer decoder
        if target_ids is not None:
            # Training: teacher forcing
            tgt = self.symbol_emb(target_ids)  # [batch, tgt_len, embed_dim]
            tgt = self.pos_enc(tgt)
            # causal mask for decoder
            tgt_len = target_ids.size(1)
            mask = torch.triu(
                torch.ones(tgt_len, tgt_len, device=input_ids.device),
                diagonal=1,
            ).bool()
            decoder_output = self.transformer_decoder(
                tgt, memory, tgt_mask=mask
            )
        else:
            # Inference / generation
            decoder_output = self.transformer_decoder(
                x, memory, tgt_mask=None
            )

        # Policy head: predict next action
        policy_logits = self.policy_head(decoder_output)  # [batch, seq_len, policy_vocab_size]

        # Value head: estimate proof completion probability
        # Use the final decoder output for the last token
        final_output = decoder_output[:, -1, :]  # [batch, embed_dim]
        value = torch.sigmoid(self.value_head(final_output))  # [batch, 1]

        return policy_logits, value


class ProofNetDataset(Dataset):
    """Dataset of proof trajectories for supervised fine-tuning."""

    def __init__(
        self,
        examples: List[Tuple[List[int], List[int], int]],  # (input_ids, target_ids, reward)
        config: ProofNetConfig,
    ):
        self.examples = examples
        self.max_len = config.max_proof_len
        self.pad_id = 0  # Assuming 0 is PAD

    def __len__(self) -> int:
        return len(self.examples)

    def _collate(self, batch):
        input_ids, target_ids, rewards = zip(*batch)

        # Pad sequences
        input_padded = nn.utils.rnn.pad_sequence(
            [torch.tensor(ids) for ids in input_ids],
            batch_first=True,
            padding_value=self.pad_id,
        )
        # Trim/pad to max_len
        if input_padded.size(1) > self.max_len:
            input_padded = input_padded[:, :self.max_len]
        elif input_padded.size(1) < self.max_len:
            pad_size = self.max_len - input_padded.size(1)
            input_padded = F.pad(input_padded, (0, pad_size), value=self.pad_id)

        target_padded = nn.utils.rnn.pad_sequence(
            [torch.tensor(ids) for ids in target_ids],
            batch_first=True,
            padding_value=self.pad_id,
        )
        if target_padded.size(1) > self.max_len:
            target_padded = target_padded[:, :self.max_len]
        elif target_padded.size(1) < self.max_len:
            pad_size = self.max_len - target_padded.size(1)
            target_padded = F.pad(target_padded, (0, pad_size), value=self.pad_id)

        rewards = torch.tensor(rewards, dtype=torch.float32)

        return input_padded, target_padded, rewards

    def __getitem__(self, idx: int) -> Tuple[torch.Tensor, torch.Tensor, torch.Tensor]:
        input_ids, target_ids, reward = self.examples[idx]
        return (
            torch.tensor(input_ids, dtype=torch.long),
            torch.tensor(target_ids, dtype=torch.long),
            torch.tensor(reward, dtype=torch.float32),
        )


# ---------------------------------------------------------------------------
# Training utilities
# ---------------------------------------------------------------------------

@torch.no_grad()
def generate_proof_step(
    model: ProofNetTransformer,
    input_ids: torch.Tensor,
    start_idx: int = 0,
    max_steps: int = 50,
    temperature: float = 1.0,
) -> List[int]:
    """Greedy / beam-light generation of proof steps."""

    model.eval()
    generated: List[int] = []
    current = input_ids[:, start_idx:start_idx + 1] if input_ids.dim() > 1 else input_ids[start_idx:start_idx + 1]

    for _ in range(max_steps):
        policy_logits, _ = model(input_ids if input_ids.dim() > 1 else input_ids.unsqueeze(0))
        # Get logits for last position
        last_logits = policy_logits[:, -1, :] / temperature  # [batch, vocab]
        probs = F.softmax(last_logits, dim=-1)
        next_id = torch.multinomial(probs, num_samples=1).squeeze(-1).tolist()
        if next_id == 0:  # PAD token, stop
            break
        generated.append(next_id)
        # Append and continue (simplified - real impl would use proper caching)
        if input_ids.dim() == 1:
            input_ids = torch.tensor([next_id])
        else:
            input_ids = torch.cat([input_ids, torch.tensor([[next_id]])], dim=1)

    return generated


def compute_cross_entropy_loss(
    policy_logits: torch.Tensor,
    target_ids: torch.Tensor,
    ignore_index: int = -100,
) -> torch.Tensor:
    """Standard cross-entropy loss for policy prediction."""
    loss_fn = nn.CrossEntropyLoss(ignore_index=ignore_index)
    b, s, v = policy_logits.shape
    loss = loss_fn(
        policy_logits.reshape(b * s, v),
        target_ids.reshape(b * s).long(),
    )
    return loss


def compute_value_loss(
    predicted_value: torch.Tensor,
    target_reward: torch.Tensor,
) -> torch.Tensor:
    """MSE loss for value head training."""
    loss_fn = nn.MSELoss()
    return loss_fn(predicted_value.squeeze(-1), target_reward)


def save_checkpoint(
    model: ProofNetTransformer,
    optimizer: torch.optim.Optimizer,
    step: int,
    path: str,
) -> None:
    """Save model checkpoint."""
    ckpt = {
        'step': step,
        'model_state_dict': model.state_dict(),
        'optimizer_state_dict': optimizer.state_dict(),
    }
    torch.save(ckpt, path)


def load_checkpoint(
    model: ProofNetTransformer,
    optimizer: Optional[torch.optim.Optimizer],
    path: str,
) -> int:
    """Load model checkpoint. Returns the step number."""
    ckpt = torch.load(path, weights_only=False)
    model.load_state_dict(ckpt['model_state_dict'])
    if optimizer is not None:
        optimizer.load_state_dict(ckpt['optimizer_state_dict'])
    return ckpt.get('step', 0)


# ---------------------------------------------------------------------------
# Hybrid logic / ↓x.φ specific components
# ---------------------------------------------------------------------------

class DownarrowEncoder(nn.Module):
    """Encodes ↓x.φ (downarrow/binder) for the proof network."""

    def __init__(self, embed_dim: int, vocab_size: int):
        super().__init__()
        self.state_embedding = nn.Embedding(vocab_size, embed_dim)
        self.embed_dim = embed_dim

    def forward(self, state_id: torch.Tensor, formula_emb: torch.Tensor) -> torch.Tensor:
        """
        state_id: [batch] token id for the state variable x
        formula_emb: [batch, seq_len, embed_dim] embedding of φ

        Returns combined embedding with state variable bound.
        """
        state_vec = self.state_embedding(state_id)  # [batch, embed_dim]
        state_vec_expanded = state_vec.unsqueeze(1).expand(-1, formula_emb.size(1), -1)
        combined = formula_emb + state_vec_expanded
        return combined


class TableauxRulePredictor(nn.Module):
    """Lightweight predictor for which tableaux rule to apply next."""

    def __init__(self, config: ProofNetConfig):
        super().__init__()
        self.config = config
        self.transformer = ProofNetTransformer(config)

    def predict_rule(
        self,
        formula_tokens: torch.Tensor,
        branch_state: torch.Tensor,
    ) -> torch.Tensor:
        """
        Predict the next tableaux rule.

        Returns logits over rule indices [batch, num_rules].
        """
        # Combine formula tokens with branch state
        combined = torch.cat([formula_tokens.unsqueeze(-1).expand(-1, -1, self.config.embed_dim), branch_state], dim=-1)
        # Simplified: just use the transformer policy head
        logits, _ = self.transformer(formula_tokens.unsqueeze(0))  # batch=1 assumed
        # Take the last token's logits for rule prediction
        rule_logits = logits[:, -1, :self.config.modality_vocab_size * 2 + 50]
        return rule_logits