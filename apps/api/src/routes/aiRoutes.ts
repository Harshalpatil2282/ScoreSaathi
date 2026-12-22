import { Router } from 'express';
import { aiChatSchema, aiExplainSchema } from '@scoresaathi/shared';
import { prisma } from '../config/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { aiLimiter } from '../middleware/rateLimit.js';
import { asyncHandler, validateBody } from '../middleware/validate.js';
import { ForbiddenError } from '../utils/errors.js';
import { decimalToNullableNumber, decimalToNumber } from '../utils/money.js';
import { maskAccountForAi, redactSensitiveText } from '../utils/redactor.js';
import { geminiService } from '../integrations/gemini.js';
import { runCreditAnalysis } from '../services/analysisEngine.js';

export const aiRouter = Router();
aiRouter.use(requireAuth, aiLimiter);

async function buildDeidentifiedContext(userId: string, reportId?: string, planId?: string): Promise<string> {
  const parts: string[] = [];

  const report = reportId
    ? await prisma.creditReport.findFirst({
        where: { id: reportId, userId },
        include: { accounts: true, enquiries: true },
      })
    : await prisma.creditReport.findFirst({
        where: { userId, status: 'CONFIRMED' },
        orderBy: [{ reportDate: 'desc' }, { createdAt: 'desc' }],
        include: { accounts: true, enquiries: true },
      });

  const accountIndexById = new Map<string, number>();

  if (report) {
    report.accounts.forEach((a, idx) => accountIndexById.set(a.id, idx));
    const analysis = runCreditAnalysis({
      reportId: report.id,
      reportDate: (report.reportDate ?? report.createdAt).toISOString().slice(0, 10),
      bureauName: report.bureauName,
      reportedScore: report.reportedScore,
      isSynthetic: report.isSynthetic,
      accounts: report.accounts.map((a) => ({
        id: a.id,
        lenderName: a.lenderName,
        maskedAccountNumber: 'REDACTED',
        accountType: a.accountType,
        accountStatus: a.accountStatus,
        currentBalance: decimalToNumber(a.currentBalance),
        creditLimit: decimalToNullableNumber(a.creditLimit),
        overdueAmount: decimalToNumber(a.overdueAmount),
        minimumDue: decimalToNullableNumber(a.minimumDue),
        emiAmount: decimalToNullableNumber(a.emiAmount),
        daysPastDue: a.daysPastDue,
        openedDate: a.openedDate?.toISOString().slice(0, 10) ?? null,
        paymentStatusText: a.paymentStatusText,
      })),
      enquiries: report.enquiries.map((e) => ({
        enquiryDate: e.enquiryDate.toISOString().slice(0, 10),
        enquirerName: 'Lender',
        enquiryPurpose: e.enquiryPurpose,
      })),
    });

    parts.push(
      [
        `Report Summary (DE-IDENTIFIED, ${report.isSynthetic ? 'SYNTHETIC DEMO DATA' : 'USER CONFIRMED'}):`,
        `- Report Date: ${analysis.reportDate}`,
        `- Reported Score: ${analysis.reportedScore ?? 'Unavailable'}`,
        `- Active Accounts: ${analysis.activeAccountsCount}, Closed: ${analysis.closedAccountsCount}, Overdue: ${analysis.overdueAccountsCount}`,
        `- Total Outstanding: ₹${analysis.totalOutstanding.toLocaleString('en-IN')}`,
        `- Card Utilisation: ${analysis.overallUtilisationPct !== null ? `${analysis.overallUtilisationPct}%` : 'Unavailable'}`,
        `- Recent Enquiries (90d): ${analysis.recentEnquiries90d}`,
        'Accounts (anonymised identifiers):',
        ...report.accounts.map(
          (a, i) =>
            `  * ${maskAccountForAi(a.lenderName, a.accountType, i)}: Status=${a.accountStatus}, Bal=₹${decimalToNumber(a.currentBalance).toLocaleString('en-IN')}, Limit=${a.creditLimit !== null ? `₹${decimalToNumber(a.creditLimit).toLocaleString('en-IN')}` : 'N/A'}, Util=${a.utilisationPct !== null ? `${decimalToNumber(a.utilisationPct)}%` : 'N/A'}, Overdue=₹${decimalToNumber(a.overdueAmount).toLocaleString('en-IN')}, DPD=${a.daysPastDue}`,
        ),
        'Key Rule-Based Observations:',
        ...analysis.observations.slice(0, 5).map((o) => `  * [${o.priority}] ${o.title}: ${o.actualValue}`),
      ].join('\n'),
    );
  }

  const plan = planId
    ? await prisma.paymentPlan.findFirst({
        where: { id: planId, userId },
        include: { actions: { include: { account: { select: { lenderName: true, accountType: true } } }, orderBy: { sequenceOrder: 'asc' } } },
      })
    : await prisma.paymentPlan.findFirst({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        include: { actions: { include: { account: { select: { lenderName: true, accountType: true } } }, orderBy: { sequenceOrder: 'asc' } } },
      });

  if (plan) {
    parts.push(
      [
        'Latest Deterministic Payment Plan:',
        `- Monthly Budget: ₹${decimalToNumber(plan.monthlyBudget).toLocaleString('en-IN')}`,
        `- Mandatory Total: ₹${decimalToNumber(plan.mandatoryTotal).toLocaleString('en-IN')}`,
        `- Budget Sufficient: ${plan.isBudgetSufficient ? 'Yes' : `No (Shortfall ₹${decimalToNumber(plan.shortfallAmount).toLocaleString('en-IN')})`}`,
        `- Current → Projected Card Utilisation: ${plan.currentCardUtilisationPct ?? 'N/A'}% → ${plan.projectedCardUtilisationPct ?? 'N/A'}%`,
        ...plan.actions.map((a, i) => {
          const stableIdx = accountIndexById.get(a.accountId) ?? i;
          return `  ${i + 1}. ${a.stepCategory} — ${maskAccountForAi(a.account.lenderName, a.account.accountType, stableIdx)}: ₹${decimalToNumber(a.recommendedAmount).toLocaleString('en-IN')} (Suggested date: ${a.suggestedPaymentDate.toISOString().slice(0, 10)})`;
        }),
      ].join('\n'),
    );
  }

  return redactSensitiveText(parts.join('\n\n'));
}

async function ensureAiConsent(userId: string): Promise<void> {
  const consent = await prisma.consent.findUnique({
    where: { userId_consentType: { userId, consentType: 'AI_ANALYSIS' } },
  });
  if (consent && !consent.granted) {
    throw new ForbiddenError(
      'AI analysis consent is currently disabled. Enable it in Privacy & Consent settings to use ScoreSaathi AI explanations.',
      'AI_CONSENT_REQUIRED',
    );
  }
}

aiRouter.post(
  '/chat',
  validateBody(aiChatSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    await ensureAiConsent(userId);

    const { message, language, reportId, planId, conversationHistory } = req.body;
    const context = await buildDeidentifiedContext(userId, reportId, planId);

    const result = await geminiService.generateExplanation({
      userPrompt: message,
      deidentifiedContext: context,
      language,
      conversationHistory,
      type: 'CHAT',
    });

    res.json({ success: true, data: result });
  }),
);

aiRouter.post(
  '/explain',
  validateBody(aiExplainSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    await ensureAiConsent(userId);

    const { type, language, reportId, planId, term, observationCode, disputeContext } = req.body;
    let prompt = '';
    let context = '';

    if (type === 'DISPUTE_DRAFT' && disputeContext) {
      context = [
        `Lender: ${disputeContext.lenderName}`,
        `Bureau: ${disputeContext.bureauName}`,
        `Masked Account: ${redactSensitiveText(disputeContext.maskedAccountNumber)}`,
        `Issue Category: ${disputeContext.issueCategory}`,
        disputeContext.reportedValue ? `Reported Value: ${disputeContext.reportedValue}` : '',
        disputeContext.expectedValue ? `User-Expected Value: ${disputeContext.expectedValue}` : '',
      ]
        .filter(Boolean)
        .join('\n');
      prompt = `Draft a polite, formal credit information verification / dispute letter in ${language === 'en' ? 'English' : language === 'hi' ? 'Hindi' : 'Marathi'} based strictly on these user-confirmed facts (do NOT invent proof or threaten unfairly; include placeholders for name, phone, and supporting receipts): ${disputeContext.userConfirmedFacts}`;
    } else if (type === 'TERM') {
      prompt = `Explain the Indian credit-report financial term "${term ?? 'credit utilisation'}" in very simple everyday language with a small INR example.`;
    } else if (type === 'PAYMENT_PLAN') {
      context = await buildDeidentifiedContext(userId, reportId, planId);
      prompt = 'Explain the deterministic payment plan step by step so the user understands why each payment is prioritized in that order. Do NOT change any amounts.';
    } else if (type === 'OBSERVATION') {
      context = await buildDeidentifiedContext(userId, reportId, planId);
      prompt = `Explain the credit observation "${observationCode ?? 'overall credit profile'}", why lenders care about it, and practical safe next steps.`;
    } else {
      context = await buildDeidentifiedContext(userId, reportId, planId);
      prompt = 'Give a simple, clear summary of this de-identified credit report, highlighting the top strengths, key risks, and practical next actions.';
    }

    const result = await geminiService.generateExplanation({
      userPrompt: prompt,
      deidentifiedContext: context,
      language,
      type,
    });

    res.json({ success: true, data: result });
  }),
);
