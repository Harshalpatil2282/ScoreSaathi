from app.parsers.base import BaseCreditReportParser, extract_masked_pan_from_text, extract_score, redact_preview
from app.parsers.cibil_generic import CibilGenericParser
from app.parsers.experian_generic import OtherBureauGenericParser
from app.parsers.synthetic import SyntheticDemoParser
from app.schemas.report import ParsedReportResponse


class ParserRegistry:
    """Extensible registry for bureau-specific PDF parsers."""

    def __init__(self) -> None:
        # Priority order matters: synthetic demo first, then bureau-specific parsers
        self._parsers: list[BaseCreditReportParser] = [
            SyntheticDemoParser(),
            CibilGenericParser(),
            OtherBureauGenericParser(),
        ]

    def parse_text(self, text: str, page_count: int) -> ParsedReportResponse:
        stripped = (text or "").strip()
        if len(stripped) < 30:
            return ParsedReportResponse(
                bureauName="OTHER",
                extractionMethod="fallback",
                parserUsed="scanned_or_empty_fallback",
                confidenceScore=0.0,
                warnings=[
                    "This PDF appears to be scanned, image-based, or contains insufficient selectable text.",
                    "ScoreSaathi never fabricates credit data. Please enter your report details manually.",
                ],
                accounts=[],
                enquiries=[],
                pageCount=page_count,
                needsManualEntry=True,
            )

        for parser in self._parsers:
            if parser.can_parse(stripped):
                return parser.parse(stripped, page_count)

        # Unknown text-based PDF fallback
        return ParsedReportResponse(
            bureauName="OTHER",
            reportedScore=extract_score(stripped),
            maskedPan=extract_masked_pan_from_text(stripped),
            extractionMethod="fallback",
            parserUsed="unknown_layout_fallback",
            confidenceScore=20.0,
            warnings=[
                "The PDF format could not be matched to a supported bureau parser.",
                "No financial data was guessed. Please review metadata and add accounts manually.",
            ],
            accounts=[],
            enquiries=[],
            rawTextPreview=redact_preview(stripped),
            pageCount=page_count,
            needsManualEntry=True,
        )


registry = ParserRegistry()
