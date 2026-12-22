import { RBI_DISPUTE_RULES, type DisputeEligibilityInfo } from '@scoresaathi/shared';

function addCalendarDays(iso: string, days: number): string {
  const dt = new Date(`${iso}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/**
 * Computes dispute regulatory timeline references under RBI circular RBI/2023-24/72.
 * ALWAYS frames compensation as POTENTIAL eligibility — NEVER confirmed entitlement.
 */
export function computeDisputeEligibility(
  submittedDateIso: string | null | undefined,
  resolutionDateIso?: string | null,
  asOfIso?: string,
): DisputeEligibilityInfo {
  if (!submittedDateIso) {
    return {
      daysSinceSubmission: null,
      lenderWindowDueDate: null,
      totalWindowDueDate: null,
      isPastLenderWindow: false,
      isPastTotalWindow: false,
      delayDaysBeyond30: 0,
      potentialCompensationInr: 0,
      label: 'Not yet submitted — clock starts upon confirmed filing with lender/bureau.',
      disclaimer: RBI_DISPUTE_RULES.DISCLAIMER,
    };
  }

  const startStr = submittedDateIso.slice(0, 10);
  const endStr = (resolutionDateIso ?? asOfIso ?? new Date().toISOString().slice(0, 10)).slice(0, 10);

  const startMs = new Date(`${startStr}T00:00:00Z`).getTime();
  const endMs = new Date(`${endStr}T00:00:00Z`).getTime();
  const daysSince = Math.max(0, Math.floor((endMs - startMs) / (1000 * 60 * 60 * 24)));

  const lenderWindowDueDate = addCalendarDays(startStr, RBI_DISPUTE_RULES.LENDER_RESOLUTION_DAYS);
  const totalWindowDueDate = addCalendarDays(startStr, RBI_DISPUTE_RULES.TOTAL_RESOLUTION_DAYS);
  const isPastLenderWindow = daysSince > RBI_DISPUTE_RULES.LENDER_RESOLUTION_DAYS;
  const isPastTotalWindow = daysSince > RBI_DISPUTE_RULES.TOTAL_RESOLUTION_DAYS;
  const delayDaysBeyond30 = Math.max(0, daysSince - RBI_DISPUTE_RULES.TOTAL_RESOLUTION_DAYS);
  const potentialCompensationInr = delayDaysBeyond30 * RBI_DISPUTE_RULES.COMPENSATION_PER_DELAY_DAY_INR;

  let label = `Day ${daysSince} of ${RBI_DISPUTE_RULES.TOTAL_RESOLUTION_DAYS}-day reference window.`;
  if (isPastTotalWindow) {
    label = `Past 30-day window by ${delayDaysBeyond30} day(s) — potential compensation eligibility: ₹${potentialCompensationInr.toLocaleString('en-IN')} (NOT confirmed entitlement).`;
  } else if (isPastLenderWindow) {
    label = `Past 21-day lender window — currently in final 9-day bureau update reference period.`;
  }

  return {
    daysSinceSubmission: daysSince,
    lenderWindowDueDate,
    totalWindowDueDate,
    isPastLenderWindow,
    isPastTotalWindow,
    delayDaysBeyond30,
    potentialCompensationInr,
    label,
    disclaimer: RBI_DISPUTE_RULES.DISCLAIMER,
  };
}
