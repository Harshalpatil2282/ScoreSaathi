from abc import ABC, abstractmethod
from datetime import datetime
import re
from typing import Optional
from app.schemas.report import AccountStatus, AccountType, ParsedReportResponse


def parse_inr_amount(value: Optional[str]) -> Optional[float]:
    if not value:
        return None
    raw = value.strip()
    if not raw or raw.upper() in {"-", "N/A", "NA", "NIL", "NONE"}:
        return None
    cleaned = re.sub(r"(?:₹|\b(?:INR|Rs\.?)\b|,|\s+)", "", raw, flags=re.IGNORECASE)
    if not cleaned:
        return None
    match = re.search(r"-?\d+(?:\.\d{1,2})?", cleaned)
    if not match:
        return None
    try:
        num = float(match.group(0))
        return max(0.0, round(num, 2))
    except ValueError:
        return None


def parse_date_iso(value: Optional[str]) -> Optional[str]:
    if not value:
        return None
    cleaned = value.strip()
    for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%d %b %Y", "%d %B %Y", "%Y/%m/%d", "%d-%b-%Y"):
        try:
            return datetime.strptime(cleaned, fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue
    return None


def mask_pan(raw: Optional[str]) -> Optional[str]:
    if not raw:
        return None
    token = re.sub(r"\s+", "", raw.upper())
    if len(token) < 4:
        return None
    return f"XXXXXX{token[-4:]}"


def mask_account_number(raw: str) -> str:
    cleaned = raw.strip()
    digits = re.sub(r"\D", "", cleaned)
    if len(digits) >= 4:
        return f"XXXX-XXXX-{digits[-4:]}"
    if "X" in cleaned.upper() or "*" in cleaned:
        return cleaned[:32]
    if len(cleaned) >= 4:
        return f"XXXX-{cleaned[-4:]}"
    return "XXXX"


def normalize_account_type(text: str) -> AccountType:
    upper = text.upper()
    if "CREDIT CARD" in upper or "CC" == upper.strip():
        return "CREDIT_CARD"
    if "PERSONAL LOAN" in upper or "PL" == upper.strip():
        return "PERSONAL_LOAN"
    if "HOME LOAN" in upper or "HOUSING" in upper:
        return "HOME_LOAN"
    if "AUTO" in upper or "VEHICLE" in upper or "CAR LOAN" in upper:
        return "AUTO_LOAN"
    if "EDUCATION" in upper:
        return "EDUCATION_LOAN"
    if "GOLD" in upper:
        return "GOLD_LOAN"
    if "CONSUMER" in upper:
        return "CONSUMER_DURABLE_LOAN"
    if "BUSINESS" in upper:
        return "BUSINESS_LOAN"
    if "OVERDRAFT" in upper:
        return "OVERDRAFT"
    return "OTHER"


def normalize_account_status(text: str) -> AccountStatus:
    upper = text.upper()
    if "WRITTEN" in upper:
        return "WRITTEN_OFF"
    if "SETTLED" in upper:
        return "SETTLED"
    if "RESTRUCT" in upper:
        return "RESTRUCTURED"
    if "OVERDUE" in upper or "SMA" in upper or "PAST DUE" in upper or "SUBSTANDARD" in upper:
        return "OVERDUE"
    if "CLOSED" in upper:
        return "CLOSED"
    if "ACTIVE" in upper or "OPEN" in upper or "STD" in upper or "CURRENT" in upper or "REGULAR" in upper:
        return "ACTIVE"
    return "UNKNOWN"


def extract_score(text: str) -> Optional[int]:
    patterns = [
        r"(?:Reported\s+Credit\s+Score|Credit\s+Score|CIBIL\s+Score|Bureau\s+Score|Experian\s+Score|Score)\s*[:\-]?\s*(\d{3})\b",
    ]
    for pat in patterns:
        for match in re.finditer(pat, text, flags=re.IGNORECASE):
            score = int(match.group(1))
            if 300 <= score <= 900:
                return score
    return None


def extract_masked_pan_from_text(text: str) -> Optional[str]:
    match = re.search(r"\bPAN\s*[:\-]?\s*([A-Z0-9X\*]{6,12})\b", text, flags=re.IGNORECASE)
    if match:
        return mask_pan(match.group(1))
    return None


def redact_preview(text: str, limit: int = 800) -> str:
    """Remove full PAN-like sequences before sending any preview snippet."""
    redacted = re.sub(r"\b[A-Z]{5}\d{4}[A-Z]\b", "XXXXXX****", text)
    redacted = re.sub(r"\b\d{12,16}\b", "XXXX-XXXX-****", redacted)
    return redacted[:limit].strip()


class BaseCreditReportParser(ABC):
    name: str = "base"

    @abstractmethod
    def can_parse(self, text: str) -> bool:
        raise NotImplementedError

    @abstractmethod
    def parse(self, text: str, page_count: int) -> ParsedReportResponse:
        raise NotImplementedError
