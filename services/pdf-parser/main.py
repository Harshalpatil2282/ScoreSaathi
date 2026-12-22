from io import BytesIO
import pdfplumber
from fastapi import Depends, FastAPI, File, HTTPException, UploadFile, status
from app.auth import verify_service_token
from app.config import settings
from app.parsers.registry import registry
from app.schemas.report import ParsedReportResponse

app = FastAPI(
    title="ScoreSaathi PDF Parser Service",
    description="Internal FastAPI service for extracting structured JSON from text-based Indian credit report PDFs.",
    version="1.0.0",
    docs_url="/docs" if settings.environment != "production" else None,
    redoc_url=None,
)


@app.get("/health")
def health() -> dict:
    return {
        "status": "ok",
        "service": settings.service_name,
        "environment": settings.environment,
    }


@app.get("/ready")
def ready() -> dict:
    return {
        "status": "ready",
        "parsers": ["synthetic_demo_v1", "cibil_generic_v1", "indian_bureau_metadata_v1"],
        "tokenConfigured": bool(settings.service_token.strip()),
    }


@app.post(
    "/v1/parse-report",
    response_model=ParsedReportResponse,
    dependencies=[Depends(verify_service_token)],
)
async def parse_report(file: UploadFile = File(...)) -> ParsedReportResponse:
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PDF files are accepted.",
        )

    content = await file.read()
    if len(content) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded PDF is empty.",
        )

    if len(content) > settings.max_file_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"PDF exceeds maximum allowed size of {settings.max_file_bytes // (1024 * 1024)} MB.",
        )

    # Check PDF magic bytes
    if not content.startswith(b"%PDF-"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid file header. File is not a valid PDF document.",
        )

    try:
        full_text_parts: list[str] = []
        with pdfplumber.open(BytesIO(content)) as pdf:
            page_count = len(pdf.pages)
            for page in pdf.pages[:40]:  # Safety cap
                extracted = page.extract_text() or ""
                if extracted:
                    full_text_parts.append(extracted)
    except Exception:
        return ParsedReportResponse(
            bureauName="OTHER",
            extractionMethod="fallback",
            parserUsed="corrupted_or_encrypted_pdf",
            confidenceScore=0.0,
            warnings=[
                "Could not read this PDF (it may be password-protected, corrupted, or unsupported).",
                "ScoreSaathi never stores bureau passwords. Please unlock locally or enter account details manually.",
            ],
            accounts=[],
            enquiries=[],
            pageCount=0,
            needsManualEntry=True,
        )

    combined_text = "\n\n".join(full_text_parts)
    return registry.parse_text(combined_text, page_count=page_count)
