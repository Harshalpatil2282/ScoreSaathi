import re
from app.parsers.base import (
    BaseCreditReportParser,
    extract_masked_pan_from_text,
    extract_score,
    mask_account_number,
    normalize_account_status,
    normalize_account_type,
    parse_date_iso,
    parse_inr_amount,
    redact_preview,
)
from app.schemas.report import ParsedAccount, ParsedReportResponse


class CibilGenericParser(BaseCreditReportParser):
    """Modular best-effort parser for text-based TransUnion CIBIL style PDFs."""

    name = "cibil_generic_v1"

    def can_parse(self, text: str) -> bool:
        upper = text.upper()
        return "CIBIL" in upper or "TRANSUNION" in upper

    def parse(self, text: str, page_count: int) -> ParsedReportResponse:
        score = extract_score(text)
        date_match = re.search(
            r"(?:Date\s+of\s+Issue|Report\s+Date|Control\s+Date)\s*[:\-]?\s*([0-9]{2}[-/][0-9]{2}[-/][0-9]{4}|[0-9]{4}-[0-9]{2}-[0-9]{2})",
            text,
            flags=re.IGNORECASE,
        )
        report_date = parse_date_iso(date_match.group(1)) if date_match else None

        accounts: list[ParsedAccount] = []
        # Conservative regex extraction for member/account sections — never invent missing data
        member_blocks = re.split(r"(?=MEMBER\s+NAME\s*[:\-])", text, flags=re.IGNORECASE)
        for block in member_blocks[1:]:
            lender_m = re.search(r"MEMBER\s+NAME\s*[:\-]\s*(.+)", block, flags=re.IGNORECASE)
            type_m = re.search(r"ACCOUNT\s+TYPE\s*[:\-]\s*(.+)", block, flags=re.IGNORECASE)
            acct_m = re.search(r"ACCOUNT\s+(?:NUMBER|NO\.?)\s*[:\-]\s*(\S+)", block, flags=re.IGNORECASE)
            bal_m = re.search(r"CURRENT\s+BALANCE\s*[:\-]?\s*([₹Rs\.,\d\s]+)", block, flags=re.IGNORECASE)
            limit_m = re.search(r"(?:CREDIT\s+LIMIT|HIGH\s+CREDIT)\s*[:\-]?\s*([₹Rs\.,\d\s]+)", block, flags=re.IGNORECASE)
            overdue_m = re.search(r"AMOUNT\s+OVERDUE\s*[:\-]?\s*([₹Rs\.,\d\s]+)", block, flags=re.IGNORECASE)
            open_m = re.search(r"DATE\s+OPENED\s*[:\-]?\s*([0-9]{2}[-/][0-9]{2}[-/][0-9]{4}|[0-9]{4}-[0-9]{2}-[0-9]{2})", block, flags=re.IGNORECASE)
            close_m = re.search(r"DATE\s+CLOSED\s*[:\-]?\s*([0-9]{2}[-/][0-9]{2}[-/][0-9]{4}|[0-9]{4}-[0-9]{2}-[0-9]{2})", block, flags=re.IGNORECASE)

            if not lender_m:
                continue
            bal = parse_inr_amount(bal_m.group(1) if bal_m else None)
            if bal is None:
                continue

            closed_date = parse_date_iso(close_m.group(1)) if close_m else None
            overdue = parse_inr_amount(overdue_m.group(1) if overdue_m else None) or 0.0
            status = "CLOSED" if closed_date else ("OVERDUE" if overdue > 0 else "ACTIVE")

            accounts.append(
                ParsedAccount(
                    lenderName=lender_m.group(1).strip()[:120],
                    maskedAccountNumber=mask_account_number(acct_m.group(1) if acct_m else "XXXX"),
                    accountType=normalize_account_type(type_m.group(1) if type_m else "OTHER"),
                    currentBalance=bal,
                    creditLimit=parse_inr_amount(limit_m.group(1) if limit_m else None),
                    overdueAmount=overdue,
                    openedDate=parse_date_iso(open_m.group(1)) if open_m else None,
                    closedDate=closed_date,
                    accountStatus=normalize_account_status(status),
                    extractionConfidence=0.68,
                )
            )

        warnings = [
            "Automated CIBIL-style text extraction is best-effort because PDF layouts vary across versions.",
            "Review and verify every account, credit limit, due date, and overdue amount before confirming.",
        ]
        if not accounts:
            warnings.append("No structured account blocks were detected. Please use manual entry to add accounts.")

        return ParsedReportResponse(
            bureauName="CIBIL",
            bureauLabel="TransUnion CIBIL (Detected from PDF text)",
            reportDate=report_date,
            reportedScore=score,
            isSynthetic=False,
            maskedPan=extract_masked_pan_from_text(text),
            extractionMethod="pdfplumber" if accounts else "fallback",
            parserUsed=self.name,
            confidenceScore=72.0 if accounts else 30.0,
            warnings=warnings,
            accounts=accounts,
            enquiries=[],
            rawTextPreview=redact_preview(text),
            pageCount=page_count,
            needsManualEntry=len(accounts) == 0,
        )
