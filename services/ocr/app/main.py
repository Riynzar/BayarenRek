import asyncio
import io
import os
import re
from contextlib import asynccontextmanager
from typing import Any, Dict, Optional

from fastapi import FastAPI, File, HTTPException, UploadFile
from PIL import Image, UnidentifiedImageError

from app.parser import normalize_cord_output

OCR_MOCK = os.getenv("OCR_MOCK", "true").lower() == "true"
MODEL_NAME = os.getenv(
    "OCR_MODEL_NAME", "naver-clova-ix/donut-base-finetuned-cord-v2"
)
MAX_IMAGE_DIM = int(os.getenv("OCR_MAX_IMAGE_DIM", "1280"))

# Only one Donut inference runs at a time to stay safely within 4 GB RAM VMs.
inference_lock = asyncio.Lock()

_processor: Optional[Any] = None
_model: Optional[Any] = None


def _load_donut_model() -> None:
    global _processor, _model
    if OCR_MOCK:
        return
    import torch
    from transformers import DonutProcessor, VisionEncoderDecoderModel

    _processor = DonutProcessor.from_pretrained(MODEL_NAME)
    _model = VisionEncoderDecoderModel.from_pretrained(MODEL_NAME)
    _model.to(torch.device("cpu"))
    _model.eval()


def _run_donut_inference(image: Image.Image) -> Dict[str, Any]:
    import torch

    if _processor is None or _model is None:
        raise RuntimeError("Model OCR belum dimuat.")

    # Resize large photos to max 1280px before inference to bound CPU & RAM usage.
    image = image.convert("RGB")
    image.thumbnail((MAX_IMAGE_DIM, MAX_IMAGE_DIM))

    task_prompt = "<s_cord-v2>"
    decoder_input_ids = _processor.tokenizer(
        task_prompt, add_special_tokens=False, return_tensors="pt"
    ).input_ids
    pixel_values = _processor(image, return_tensors="pt").pixel_values

    with torch.no_grad():
        outputs = _model.generate(
            pixel_values,
            decoder_input_ids=decoder_input_ids,
            max_length=_model.decoder.config.max_position_embeddings,
            pad_token_id=_processor.tokenizer.pad_token_id,
            eos_token_id=_processor.tokenizer.eos_token_id,
            use_cache=True,
            bad_words_ids=[[_processor.tokenizer.unk_token_id]],
            return_dict_in_generate=True,
        )

    sequence = _processor.batch_decode(outputs.sequences)[0]
    sequence = sequence.replace(_processor.tokenizer.eos_token, "").replace(
        _processor.tokenizer.pad_token, ""
    )
    sequence = re.sub(r"<.*?>", "", sequence, count=1).strip()
    parsed = _processor.token2json(sequence)
    return normalize_cord_output(parsed)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if not OCR_MOCK:
        _load_donut_model()
    yield


app = FastAPI(
    title="BayarenRek! Receipt OCR Service",
    version="1.0.0",
    lifespan=lifespan,
)


@app.get("/health")
def health():
    return {
        "status": "ok",
        "service": "bayarenrek-ocr",
        "mock": OCR_MOCK,
        "modelLoaded": True if OCR_MOCK else (_model is not None),
    }


@app.post("/scan")
async def scan_receipt(file: UploadFile = File(...)):
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="File gambar kosong.")

    try:
        image = Image.open(io.BytesIO(raw_bytes))
        image.verify()
        image = Image.open(io.BytesIO(raw_bytes))
    except (UnidentifiedImageError, OSError):
        raise HTTPException(
            status_code=400, detail="File yang dikirim bukan gambar yang valid."
        )

    if OCR_MOCK:
        return {
            "items": [
                {"name": "Es Kopi Susu Gula Aren", "quantity": 1, "price": 18000},
                {"name": "Nasi Goreng Jawa", "quantity": 1, "price": 24000},
                {"name": "Kentang Goreng Share", "quantity": 1, "price": 15000},
            ],
            "totalAmount": 57000,
        }

    # Reject immediately with 503 if another inference is currently active.
    if inference_lock.locked():
        raise HTTPException(
            status_code=503,
            detail="Layanan OCR sedang sibuk memproses struk lain. Coba lagi beberapa detik.",
        )

    async with inference_lock:
        try:
            result = await asyncio.to_thread(_run_donut_inference, image)
            return result
        except Exception as exc:
            raise HTTPException(
                status_code=500,
                detail=f"Gagal membaca struk dengan OCR: {exc}",
            )
