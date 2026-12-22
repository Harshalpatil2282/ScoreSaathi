from app.parsers.registry import registry
from app.parsers.base import parse_inr_amount, mask_pan, mask_account_number


def test_parse_inr_amount():
    assert parse_inr_amount("INR 1,25,000.50") == 125000.5
    assert parse_inr_amount("₹4,500") == 4500.0
    assert parse_inr_amount("Rs. 1,250.75") == 1250.75
    assert parse_inr_amount("NIL") is None
    assert parse_inr_amount("N/A") is None


def test_masking_helpers():
    assert mask_pan("ABCDE1234F") == "XXXXXX234F"
    assert mask_account_number("4532987612345678") == "XXXX-XXXX-5678"


def test_synthetic_demo_parsing():
    sample = """
    SYNTHETIC DEMONSTRATION REPORT – NOT ISSUED BY ANY CREDIT BUREAU.
    Report Date: 2026-10-18
    Consumer Name: Test User
    PAN: XXXXXX9X4K
    Reported Credit Score: 684

    ACCOUNT 1
    Lender: HDFC Bank
    Account Number: XXXX-XXXX-4521
    Type: Credit Card
    Current Balance: INR 76,500.00
    Credit Limit: INR 1,00,000.00
    Overdue Amount: INR 4,500.00
    Minimum Due: INR 5,200.00
    Interest Rate: 42.0%
    Due Day: 5
    Status: Overdue
    Days Past Due: 30

    ENQUIRIES
    Bajaj Finserv | 2026-09-14 | Personal Loan | INR 2,00,000

    DISCLAIMER
    Synthetic report for testing.
    """
    result = registry.parse_text(sample, page_count=1)
    assert result.bureauName == "SYNTHETIC_DEMO"
    assert result.isSynthetic is True
    assert result.reportedScore == 684
    assert result.reportDate == "2026-10-18"
    assert len(result.accounts) == 1
    assert result.accounts[0].lenderName == "HDFC Bank"
    assert result.accounts[0].currentBalance == 76500.0
    assert result.accounts[0].creditLimit == 100000.0
    assert result.accounts[0].overdueAmount == 4500.0
    assert len(result.enquiries) == 1
    assert result.needsManualEntry is False


def test_scanned_or_empty_pdf_falls_back_without_fabricating():
    result = registry.parse_text("   ", page_count=2)
    assert result.needsManualEntry is True
    assert result.accounts == []
    assert result.extractionMethod == "fallback"
    assert result.reportedScore is None


def test_cibil_generic_parser_detects_bureau():
    sample = """
    TransUnion CIBIL Credit Information Report
    Date of Issue: 15-11-2026
    CIBIL Score: 742
    MEMBER NAME: ICICI Bank
    ACCOUNT TYPE: Credit Card
    ACCOUNT NUMBER: 4111222233334444
    CURRENT BALANCE: 25000
    CREDIT LIMIT: 100000
    AMOUNT OVERDUE: 0
    DATE OPENED: 12-03-2022
    """
    result = registry.parse_text(sample, page_count=3)
    assert result.bureauName == "CIBIL"
    assert result.reportedScore == 742
    assert len(result.accounts) == 1
    assert result.accounts[0].maskedAccountNumber == "XXXX-XXXX-4444"
    assert result.accounts[0].currentBalance == 25000.0


def test_generated_synthetic_pdf_end_to_end():
    from pathlib import Path
    from fastapi.testclient import TestClient
    from main import app

    pdf_path = (
        Path(__file__).resolve().parents[3]
        / "apps"
        / "web"
        / "public"
        / "sample-reports"
        / "synthetic-demo-report-oct-2026.pdf"
    )
    assert pdf_path.exists(), f"Missing generated PDF at {pdf_path}"

    client = TestClient(app)
    with pdf_path.open("rb") as fh:
        res = client.post(
            "/v1/parse-report",
            files={"file": ("synthetic-demo-report-oct-2026.pdf", fh, "application/pdf")},
        )
    assert res.status_code == 200
    body = res.json()
    assert body["bureauName"] == "SYNTHETIC_DEMO"
    assert body["reportedScore"] == 684
    assert len(body["accounts"]) == 3
    assert body["accounts"][0]["lenderName"] == "HDFC Bank"
    assert body["accounts"][0]["currentBalance"] == 76500.0
    assert body["accounts"][0]["overdueAmount"] == 4500.0
    assert len(body["enquiries"]) == 2
