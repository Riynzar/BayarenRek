# ==============================================================================
# Stage 1: Build virtual environment with CPU-only PyTorch & Donut OCR deps
# ==============================================================================
FROM python:3.10-slim AS builder

ENV PIP_NO_CACHE_DIR=1
WORKDIR /build

RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

COPY requirements.txt requirements-ml.txt ./

# Install FastAPI + Pillow first, then CPU-only PyTorch & Transformers (fits 4 GB RAM VM)
RUN pip install --upgrade pip \
  && pip install -r requirements.txt \
  && pip install --extra-index-url https://download.pytorch.org/whl/cpu -r requirements-ml.txt

# ==============================================================================
# Stage 2: Non-root runtime with Donut CORD-v2 weights baked at build time
# ==============================================================================
FROM python:3.10-slim AS runner

RUN apt-get update && apt-get install -y --no-install-recommends curl \
  && rm -rf /var/lib/apt/lists/*

RUN groupadd -r bayarenrek && useradd -r -g bayarenrek -m bayarenrek

COPY --from=builder /opt/venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
ENV HF_HOME=/app/.cache/huggingface
ENV OCR_MODEL_NAME=naver-clova-ix/donut-base-finetuned-cord-v2
ENV OCR_MAX_IMAGE_DIM=1280
ENV OCR_MOCK=false

WORKDIR /app

# Download Hugging Face Donut weights at build time so startup never stalls on network I/O
ARG PRELOAD_OCR_MODEL=true
RUN mkdir -p /app/.cache/huggingface \
  && if [ "$PRELOAD_OCR_MODEL" = "true" ]; then \
       python -c "from transformers import DonutProcessor, VisionEncoderDecoderModel; m='naver-clova-ix/donut-base-finetuned-cord-v2'; DonutProcessor.from_pretrained(m); VisionEncoderDecoderModel.from_pretrained(m)"; \
     fi

COPY app /app/app
RUN chown -R bayarenrek:bayarenrek /app

USER bayarenrek

EXPOSE 8000

# Single worker strictly enforces 1 inference at a time on 4 GB RAM VMs
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
