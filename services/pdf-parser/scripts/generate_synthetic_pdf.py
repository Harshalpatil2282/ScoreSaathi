"""Generate a clearly labelled synthetic demonstration PDF credit report for testing and reviewer demos."""
from pathlib import Path
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas


def generate_pdf(output_path: Path, variant: str = "oct") -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    c = canvas.Canvas(str(output_path), pagesize=A4)
    width, height = A4
    y = height - 48

    def line(text: str, bold: bool = False, size: int = 10, gap: int = 15) -> None:
        nonlocal y
        if y < 60:
            c.showPage()
            y = height - 48
        c.setFont("Helvetica-Bold" if bold else "Helvetica", size)
        c.drawString(48, y, text)
        y -= gap

    line("SYNTHETIC DEMONSTRATION REPORT – NOT ISSUED BY ANY CREDIT BUREAU.", bold=True, size=11, gap=22)
    line("ScoreSaathi Sample Credit Report (For Testing & Demo Workflow Only)", bold=True, size=12, gap=18)

    if variant == "dec":
        line("Report Date: 2026-12-18")
        line("Consumer Name: Aarav Kulkarni (Synthetic)")
        line("PAN: XXXXXX9X4K")
        line("Reported Credit Score: 718", bold=True, gap=22)

        line("ACCOUNT 1", bold=True)
        line("Lender: HDFC Bank")
        line("Account Number: XXXX-XXXX-4521")
        line("Type: Credit Card")
        line("Current Balance: INR 51,960.00")
        line("Credit Limit: INR 1,00,000.00")
        line("Overdue Amount: INR 0.00")
        line("Minimum Due: INR 2,600.00")
        line("Interest Rate: 42.0%")
        line("Due Day: 5")
        line("Next Due Date: 2027-01-05")
        line("Opened Date: 2022-04-12")
        line("Last Payment Date: 2026-11-28")
        line("Last Payment Amount: INR 24,540.00")
        line("Status: Active")
        line("Days Past Due: 0", gap=18)

        line("ACCOUNT 2", bold=True)
        line("Lender: ICICI Bank")
        line("Account Number: XXXX-XXXX-8890")
        line("Type: Credit Card")
        line("Current Balance: INR 29,900.00")
        line("Credit Limit: INR 80,000.00")
        line("Overdue Amount: INR 0.00")
        line("Minimum Due: INR 1,495.00")
        line("Interest Rate: 38.4%")
        line("Due Day: 18")
        line("Next Due Date: 2027-01-18")
        line("Opened Date: 2023-08-05")
        line("Status: Active")
        line("Days Past Due: 0", gap=18)

        line("ACCOUNT 3", bold=True)
        line("Lender: Axis Bank")
        line("Account Number: PL-XXXX-3319")
        line("Type: Personal Loan")
        line("Current Balance: INR 2,29,150.00")
        line("Credit Limit: INR 3,00,000.00")
        line("Overdue Amount: INR 0.00")
        line("EMI Amount: INR 11,250.00")
        line("Interest Rate: 13.5%")
        line("Due Day: 10")
        line("Next Due Date: 2027-01-10")
        line("Opened Date: 2024-02-20")
        line("Status: Active")
        line("Days Past Due: 0", gap=18)
    else:
        line("Report Date: 2026-10-18")
        line("Consumer Name: Aarav Kulkarni (Synthetic)")
        line("PAN: XXXXXX9X4K")
        line("Reported Credit Score: 684", bold=True, gap=22)

        line("ACCOUNT 1", bold=True)
        line("Lender: HDFC Bank")
        line("Account Number: XXXX-XXXX-4521")
        line("Type: Credit Card")
        line("Current Balance: INR 76,500.00")
        line("Credit Limit: INR 1,00,000.00")
        line("Overdue Amount: INR 4,500.00")
        line("Minimum Due: INR 5,200.00")
        line("Interest Rate: 42.0%")
        line("Due Day: 5")
        line("Next Due Date: 2026-11-05")
        line("Opened Date: 2022-04-12")
        line("Status: Overdue")
        line("Days Past Due: 30", gap=18)

        line("ACCOUNT 2", bold=True)
        line("Lender: ICICI Bank")
        line("Account Number: XXXX-XXXX-8890")
        line("Type: Credit Card")
        line("Current Balance: INR 34,200.00")
        line("Credit Limit: INR 80,000.00")
        line("Overdue Amount: INR 0.00")
        line("Minimum Due: INR 1,710.00")
        line("Interest Rate: 38.4%")
        line("Due Day: 18")
        line("Next Due Date: 2026-11-18")
        line("Opened Date: 2023-08-05")
        line("Status: Active")
        line("Days Past Due: 0", gap=18)

        line("ACCOUNT 3", bold=True)
        line("Lender: Axis Bank")
        line("Account Number: PL-XXXX-3319")
        line("Type: Personal Loan")
        line("Current Balance: INR 2,45,000.00")
        line("Credit Limit: INR 3,00,000.00")
        line("Overdue Amount: INR 0.00")
        line("EMI Amount: INR 11,250.00")
        line("Interest Rate: 13.5%")
        line("Due Day: 10")
        line("Next Due Date: 2026-11-10")
        line("Opened Date: 2024-02-20")
        line("Status: Active")
        line("Days Past Due: 0", gap=18)

    line("ENQUIRIES", bold=True)
    line("Bajaj Finserv | 2026-09-14 | Personal Loan | INR 2,00,000")
    line("Kotak Mahindra Bank | 2026-10-02 | Credit Card | INR 1,50,000", gap=18)

    line("DISCLAIMER", bold=True)
    line("SYNTHETIC DEMONSTRATION REPORT – NOT ISSUED BY ANY CREDIT BUREAU.")
    line("All figures and personal details are fictional and strictly for software demonstration.")

    c.save()


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[3]
    out_dir = root / "apps" / "web" / "public" / "sample-reports"
    generate_pdf(out_dir / "synthetic-demo-report-oct-2026.pdf", variant="oct")
    generate_pdf(out_dir / "synthetic-demo-report-dec-2026.pdf", variant="dec")
    print(f"Generated synthetic PDFs in {out_dir}")
