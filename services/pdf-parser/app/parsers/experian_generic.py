import re
from app.parsers.base import (
    BaseCreditReportParser,
    extract_masked_pan_from_text,
    extract_score,
    parse_date_iso,
    redact_preview,
)
from app.schemas.report import BureauName, ParsedReportResponse


class OtherBureauGenericParser(BaseCreditReportParser):
    """Detects Experian, Equifax, or CRIF High Mark and extracts metadata safely."""

    name = "indian_bureau_metadata_v1"

    def can_parse(self, text: str) -> bool:
        upper = text.upper()
        return any(k in upper for k in ("EXPERIAN", "EQUIFAX", "CRIF", "HIGH MARK"))

    def parse(self, text: str, page_count: int) -> ParsedReportResponse:
        upper = text.upper()
        bureau: BureauName = "OTHER"
        label = "Credit Report"
        if "EXPERIAN" in upper:
            bureau = "EXPERIAN"
            label = "Experian India"
        elif "EQUIFAX" in upper:
            bureau = "EQUIFAX"
            label = "Equifax India"
        elif "CRIF" in upper or "HIGH MARK" in upper:
            bureau = "CRIF_HIGH_MARK"
            label = "CRIF High Mark"

        score = extract_score(text)
        date_m = re.search(
            r"(?:Report\s+Date|Generated\s+On|Date)\s*[:\-]?\s*([0-9]{2}[-/][0-9]{2}[-/][0-9]{4}|[0-9]{4}-[0-9]{2}-[0-9]{2})",
            text,
            flags=re.IGNORECASE,
        )

        return ParsedReportResponse(
            bureauName=bureau,
            bureauLabel=label,
            reportDate=parse_date_iso(date_m.group(1)) if date_m else None,
            reportedScore=score,
            isSynthetic=False,
            maskedPan=extract_masked_pan_from_text(text),
            extractionMethod="fallback",
            parserUsed=self.name,
            confidenceScore=35.0,
            warnings=[
                f"Detected {label} format. Automated account-level parser for this exact layout is not yet enabled, so no account numbers were guessed.",
                "Please enter or review your account details manually before confirming the report.",
            ],
            accounts=[],
            enquiries=[],
            rawTextPreview=redact_preview(text),
            pageCount=page_count,
            needsManualEntry=True,
        )
