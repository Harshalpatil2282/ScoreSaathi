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
from app.schemas.report import ParsedAccount, ParsedEnquiry, ParsedReportResponse


class SyntheticDemoParser(BaseCreditReportParser):
    """Parser for ScoreSaathi synthetic demonstration PDF reports."""

    name = "synthetic_demo_v1"

    def can_parse(self, text: str) -> bool:
        upper = text.upper()
        return (
            "SYNTHETIC DEMONSTRATION REPORT" in upper
            or "SCORESAATHI SYNTHETIC" in upper
            or "NOT ISSUED BY ANY CREDIT BUREAU" in upper
        )

    def parse(self, text: str, page_count: int) -> ParsedReportResponse:
        report_date_match = re.search(
            r"Report\s+Date\s*[:\-]\s*([0-9]{4}-[0-9]{2}-[0-9]{2}|[0-9]{2}[-/][0-9]{2}[-/][0-9]{4}|[0-9]{2}\s+[A-Za-z]{3,9}\s+[0-9]{4})",
            text,
            flags=re.IGNORECASE,
        )
        name_match = re.search(r"Consumer\s+Name\s*[:\-]\s*(.+)", text, flags=re.IGNORECASE)
        score = extract_score(text)
        report_date = parse_date_iso(report_date_match.group(1)) if report_date_match else None

        accounts: list[ParsedAccount] = []
        # Match structured ACCOUNT <N> header lines strictly (avoid matching "Account Number:" field lines)
        block_pattern = re.compile(
            r"^[ \t]*ACCOUNT[ \t]*[:#]?[ \t]*\d+[ \t]*$\n(.*?)(?=^[ \t]*(?:ACCOUNT[ \t]*[:#]?[ \t]*\d+[ \t]*$|(?:RECENT[ \t]+)?ENQUIRIES[ \t]*$|DISCLAIMER[ \t]*$)|\Z)",
            flags=re.IGNORECASE | re.DOTALL | re.MULTILINE,
        )
        for match in block_pattern.finditer(text):
            block = match.group(1)
            fields: dict[str, str] = {}
            for line in block.splitlines():
                if ":" in line:
                    k, v = line.split(":", 1)
                    fields[k.strip().lower()] = v.strip()
            lender = fields.get("lender") or fields.get("institution")
            if not lender:
                continue
            acct_raw = fields.get("account number") or fields.get("account") or "XXXX"
            acct_type = normalize_account_type(fields.get("type") or fields.get("account type") or "OTHER")
            status = normalize_account_status(fields.get("status") or fields.get("account status") or "UNKNOWN")
            bal = parse_inr_amount(fields.get("current balance") or fields.get("balance"))
            if bal is None:
                continue

            due_day_raw = fields.get("due day")
            due_day = int(re.sub(r"\D", "", due_day_raw)) if due_day_raw and re.search(r"\d", due_day_raw) else None
            if due_day and not (1 <= due_day <= 31):
                due_day = None

            dpd_raw = fields.get("days past due") or fields.get("dpd") or "0"
            dpd_days = int(re.sub(r"\D", "", dpd_raw)) if re.search(r"\d", dpd_raw) else 0

            apr_raw = fields.get("interest rate") or fields.get("apr")
            apr_val = parse_inr_amount(apr_raw.replace("%", "")) if apr_raw else None

            accounts.append(
                ParsedAccount(
                    lenderName=lender,
                    maskedAccountNumber=mask_account_number(acct_raw),
                    accountType=acct_type,
                    currentBalance=bal,
                    creditLimit=parse_inr_amount(fields.get("credit limit") or fields.get("limit")),
                    overdueAmount=parse_inr_amount(fields.get("overdue amount") or fields.get("overdue")) or 0.0,
                    minimumDue=parse_inr_amount(fields.get("minimum due") or fields.get("min due")),
                    emiAmount=parse_inr_amount(fields.get("emi amount") or fields.get("emi")),
                    interestRateApr=apr_val,
                    dueDayOfMonth=due_day,
                    nextDueDate=parse_date_iso(fields.get("next due date") or fields.get("due date")),
                    openedDate=parse_date_iso(fields.get("opened date") or fields.get("opened")),
                    closedDate=parse_date_iso(fields.get("closed date") or fields.get("closed")),
                    lastPaymentDate=parse_date_iso(fields.get("last payment date")),
                    lastPaymentAmount=parse_inr_amount(fields.get("last payment amount")),
                    accountStatus=status,
                    paymentStatusText=fields.get("payment status") or fields.get("status"),
                    daysPastDue=dpd_days,
                    extractionConfidence=0.96,
                )
            )

        enquiries: list[ParsedEnquiry] = []
        enq_section = re.search(r"(?:RECENT\s+)?ENQUIRIES\s*\n(.*?)(?=\n\s*(?:DISCLAIMER|$))", text, flags=re.IGNORECASE | re.DOTALL)
        if enq_section:
            for line in enq_section.group(1).splitlines():
                parts = [p.strip() for p in line.split("|")]
                if len(parts) >= 3:
                    dt = parse_date_iso(parts[1])
                    if dt:
                        enquiries.append(
                            ParsedEnquiry(
                                enquirerName=parts[0],
                                enquiryDate=dt,
                                enquiryPurpose=parts[2],
                                enquiryAmount=parse_inr_amount(parts[3]) if len(parts) >= 4 else None,
                            )
                        )

        warnings = [
            "SYNTHETIC DEMONSTRATION REPORT – NOT ISSUED BY ANY CREDIT BUREAU.",
            "Please review every extracted figure and confirm before saving to your dashboard.",
        ]
        confidence = 95.0 if accounts else 45.0

        return ParsedReportResponse(
            bureauName="SYNTHETIC_DEMO",
            bureauLabel="Synthetic Demonstration Report",
            reportDate=report_date,
            reportedScore=score,
            isSynthetic=True,
            consumerName=name_match.group(1).strip() if name_match else None,
            maskedPan=extract_masked_pan_from_text(text),
            extractionMethod="pdfplumber",
            parserUsed=self.name,
            confidenceScore=confidence,
            warnings=warnings,
            accounts=accounts,
            enquiries=enquiries,
            rawTextPreview=redact_preview(text),
            pageCount=page_count,
            needsManualEntry=len(accounts) == 0,
        )
