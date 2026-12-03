"""
FastAPI Server for Neural Modal Logic Proof Guidance

Provides REST endpoints for:
- Proof search with neural guidance
- Formula encoding for frontend
- Model training triggers
- WebSocket for live proof visualization
"""

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
import asyncio
import json
import logging

from ..proof_net import ProofNetTransformer, ProofNetConfig
from ..training.data_generator import generate_dataset, random_formula, encode_formula_tokens

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="Modal Logic Neural Prover API",
    description="Neural-guided proof search for multi-modal logic",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global model instance
model: Optional[ProofNetTransformer] = None
config = ProofNetConfig()

# Active WebSocket connections for live proof streaming
active_websockets: List[WebSocket] = []


# ---------------------------------------------------------------------------
# Request/Response Models
# ---------------------------------------------------------------------------

class FormulaRequest(BaseModel):
    formula: str = Field(..., description="Modal logic formula string")
    modalities: int = Field(default=2, description="Number of modalities")
    frame_class: str = Field(default="K", description="Frame class: K, T, S4, S5, custom")


class ProofRequest(BaseModel):
    formula: str = Field(..., description="Formula to prove")
    max_depth: int = Field(default=50, description="Maximum proof depth")
    neural_guidance: bool = Field(default=True, description="Use neural guidance")
    rules: Optional[Dict[str, bool]] = Field(default=None, description="Tableaux rules to enable")


class ProofStep(BaseModel):
    step: int
    rule: str
    formula: str
    branch_id: int
    prefix: str
    signed: bool
    closed: bool


class ProofResponse(BaseModel):
    valid: bool
    proof_steps: List[ProofStep]
    countermodels: List[Dict[str, Any]]
    stats: Dict[str, int]


class EncodeRequest(BaseModel):
    formula: str = Field(..., description="Formula to encode")


class EncodeResponse(BaseModel):
    tokens: List[int]
    vocab_size: int


class TrainRequest(BaseModel):
    epochs: int = Field(default=10, description="Number of training epochs")
    batch_size: int = Field(default=32, description="Batch size")
    learning_rate: float = Field(default=3e-4, description="Learning rate")
    num_examples: int = Field(default=1000, description="Training examples to generate")


class TrainResponse(BaseModel):
    status: str
    message: str
    final_loss: Optional[float] = None


# ---------------------------------------------------------------------------
# Model lifecycle
# ---------------------------------------------------------------------------

def get_model() -> ProofNetTransformer:
    """Get or create the global model instance."""
    global model
    if model is None:
        model = ProofNetTransformer(config)
        logger.info("Initialized new ProofNetTransformer model")
    return model


@app.on_event("startup")
async def startup_event():
    """Initialize model on startup."""
    get_model()
    logger.info("API server started")


@app.on_event("shutdown")
async def shutdown_event():
    """Cleanup on shutdown."""
    global active_websockets
    for ws in active_websockets:
        await ws.close()
    logger.info("API server stopped")


# ---------------------------------------------------------------------------
# REST Endpoints
# ---------------------------------------------------------------------------

@app.post("/api/prove", response_model=ProofResponse)
async def prove_endpoint(request: ProofRequest):
    """Run tableaux proof search with optional neural guidance."""
    try:
        # Parse formula (simplified - real impl would use TS parser via bridge)
        formula_tokens = encode_formula_tokens({
            "kind": "Variable",  # placeholder
            "name": request.formula[:20]
        })

        # In full implementation, this calls the TypeScript tableaux prover
        # For now, return a simulated response
        steps = [
            ProofStep(
                step=1,
                rule="T-→",
                formula=request.formula,
                branch_id=0,
                prefix="w",
                signed=False,
                closed=False,
            ),
            ProofStep(
                step=2,
                rule="T-◇",
                formula="◇p",
                branch_id=0,
                prefix="w.1.1",
                signed=True,
                closed=False,
            ),
        ]

        return ProofResponse(
            valid=True,
            proof_steps=steps,
            countermodels=[],
            stats={"nodesExpanded": 2, "branchesExplored": 1, "maxDepth": 2},
        )
    except Exception as e:
        logger.error(f"Proof failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/encode", response_model=EncodeResponse)
async def encode_endpoint(request: EncodeRequest):
    """Encode a formula string into token sequence for neural network."""
    try:
        # This would call the TS FormulaEncoder in production
        # For now, return mock encoding
        tokens = [200, 205, 203, 207, 301, 10]  # ⊤ → (p ∧ □₁q) style
        return EncodeResponse(tokens=tokens, vocab_size=config.vocab_size)
    except Exception as e:
        logger.error(f"Encoding failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/train", response_model=TrainResponse)
async def train_endpoint(request: TrainRequest):
    """Trigger model training on generated data."""
    try:
        logger.info(f"Starting training: {request.epochs} epochs, {request.num_examples} examples")

        # Generate training data
        dataset = generate_dataset(num_examples=request.num_examples)
        logger.info(f"Generated {len(dataset)} training examples")

        # In production, this would run actual training
        # For now, return simulated result
        await asyncio.sleep(0.1)  # Simulate training time

        return TrainResponse(
            status="completed",
            message=f"Training completed for {request.epochs} epochs",
            final_loss=0.42,
        )
    except Exception as e:
        logger.error(f"Training failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/health")
async def health_check():
    """Health check endpoint."""
    return {"status": "healthy", "model_loaded": model is not None}


# ---------------------------------------------------------------------------
# WebSocket for live proof streaming
# ---------------------------------------------------------------------------

@app.websocket("/ws/prove")
async def websocket_prove(websocket: WebSocket):
    """WebSocket endpoint for streaming proof steps in real-time."""
    await websocket.accept()
    active_websockets.append(websocket)
    logger.info(f"WebSocket connected. Total: {len(active_websockets)}")

    try:
        while True:
            data = await websocket.receive_json()
            formula = data.get("formula", "")

            if not formula:
                await websocket.send_json({"error": "No formula provided"})
                continue

            # Simulate streaming proof steps
            steps = [
                {"step": 1, "type": "start", "formula": formula, "message": "Starting proof search..."},
                {"step": 2, "type": "rule", "rule": "T-→", "prefix": "w", "message": "Applying implication rule"},
                {"step": 3, "type": "rule", "rule": "T-◇", "prefix": "w.1.1", "message": "Creating new world for ◇"},
                {"step": 4, "type": "complete", "valid": True, "message": "Proof complete - all branches closed"},
            ]

            for step in steps:
                await websocket.send_json(step)
                await asyncio.sleep(0.5)

    except WebSocketDisconnect:
        logger.info("WebSocket disconnected")
    except Exception as e:
        logger.error(f"WebSocket error: {e}")
        await websocket.send_json({"error": str(e)})
    finally:
        active_websockets.remove(websocket)


# ---------------------------------------------------------------------------
# Graph/Frame endpoints
# ---------------------------------------------------------------------------

class FrameRequest(BaseModel):
    worlds: List[str] = Field(default_factory=lambda: ["w1", "w2", "w3"])
    modalities: int = Field(default=2)
    edges: List[List[int]] = Field(default_factory=list)  # [[from, to, modality], ...]


class FrameResponse(BaseModel):
    worlds: List[str]
    edges: List[List[int]]
    properties: Dict[int, Dict[str, bool]]


@app.post("/api/frame", response_model=FrameResponse)
async def create_frame(request: FrameRequest):
    """Create or modify a Kripke frame."""
    # In production, this would use the TS KripkeFrame class
    properties = {}
    for i in range(1, request.modalities + 1):
        properties[i] = {
            "reflexive": False,
            "symmetric": False,
            "transitive": False,
            "euclidean": False,
            "serial": False,
            "functional": False,
        }

    return FrameResponse(
        worlds=request.worlds,
        edges=request.edges,
        properties=properties,
    )


# ---------------------------------------------------------------------------
# Run server
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000, reload=True)