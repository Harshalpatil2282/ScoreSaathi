from typing import Literal, Optional
from pydantic import BaseModel, Field

BureauName = Literal["CIBIL", "EXPERIAN", "EQUIFAX", "CRIF_HIGH_MARK", "SYNTHETIC_DEMO", "OTHER"]
AccountType = Literal[
    "CREDIT_CARD",
    "PERSONAL_LOAN",
    "HOME_LOAN",
    "AUTO_LOAN",
    "EDUCATION_LOAN",
    "GOLD_LOAN",
    "CONSUMER_DURABLE_LOAN",
    "BUSINESS_LOAN",
    "OVERDRAFT",
    "OTHER",
]
AccountStatus = Literal[
    "ACTIVE",
    "CLOSED",
    "OVERDUE",
    "SETTLED",
    "WRITTEN_OFF",
    "RESTRUCTURED",
    "UNKNOWN",
]


class DpdEntry(BaseModel):
    month: str
    dpdCode: str
    dpdDays: int = 0


class ParsedAccount(BaseModel):
    lenderName: str
    maskedAccountNumber: str
    accountType: AccountType = "OTHER"
    ownershipType: Literal["INDIVIDUAL", "JOINT", "GUARANTOR", "OTHER"] = "INDIVIDUAL"
    currentBalance: float = Field(ge=0)
    creditLimit: Optional[float] = Field(default=None, ge=0)
    overdueAmount: float = Field(default=0.0, ge=0)
    minimumDue: Optional[float] = Field(default=None, ge=0)
    emiAmount: Optional[float] = Field(default=None, ge=0)
    interestRateApr: Optional[float] = Field(default=None, ge=0)
    dueDayOfMonth: Optional[int] = Field(default=None, ge=1, le=31)
    nextDueDate: Optional[str] = None
    openedDate: Optional[str] = None
    closedDate: Optional[str] = None
    lastPaymentDate: Optional[str] = None
    lastPaymentAmount: Optional[float] = Field(default=None, ge=0)
    accountStatus: AccountStatus = "UNKNOWN"
    paymentStatusText: Optional[str] = None
    daysPastDue: int = Field(default=0, ge=0)
    dpdHistory: list[DpdEntry] = Field(default_factory=list)
    extractionConfidence: float = Field(default=0.6, ge=0, le=1)


class ParsedEnquiry(BaseModel):
    enquirerName: str
    enquiryDate: str
    enquiryPurpose: str
    enquiryAmount: Optional[float] = Field(default=None, ge=0)


class ParsedReportResponse(BaseModel):
    bureauName: BureauName = "OTHER"
    bureauLabel: Optional[str] = None
    reportDate: Optional[str] = None
    reportedScore: Optional[int] = Field(default=None, ge=300, le=900)
    scoreRangeMin: Optional[int] = 300
    scoreRangeMax: Optional[int] = 900
    isSynthetic: bool = False
    consumerName: Optional[str] = None
    maskedPan: Optional[str] = None
    extractionMethod: Literal["pdfplumber", "manual", "fallback"] = "pdfplumber"
    parserUsed: str = "generic_fallback_v1"
    confidenceScore: float = Field(default=0.0, ge=0, le=100)
    warnings: list[str] = Field(default_factory=list)
    accounts: list[ParsedAccount] = Field(default_factory=list)
    enquiries: list[ParsedEnquiry] = Field(default_factory=list)
    rawTextPreview: Optional[str] = None
    pageCount: int = 0
    needsManualEntry: bool = False
