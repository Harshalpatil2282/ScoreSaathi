export type CalendarEventKind =
  | 'SUGGESTED_PAYMENT'
  | 'DUE_DATE'
  | 'OVERDUE_ACTION'
  | 'REPORTING_REFERENCE'
  | 'VERIFY_REPORT';

export interface ScoreSaathiCalendarEvent {
  uid: string;
  date: string; // Strictly YYYY-MM-DD
  kind: CalendarEventKind;
  title: string;
  description: string;
  amountInr?: number;
  reminderDaysBefore?: number;
  completed?: boolean;
}

export interface BuildIcsOptions {
  calendarName?: string;
  productId?: string;
  now?: Date;
}

export interface PlanActionForIcs {
  id: string;
  lenderName: string;
  maskedAccountNumber: string;
  stepCategory: string;
  recommendedAmount: number;
  dueDate: string | null;
  suggestedPaymentDate: string;
  reportingReferenceDate?: string | null;
  status: 'PENDING' | 'COMPLETED' | 'PARTIAL' | 'SKIPPED';
}

export interface BuildPlanCalendarParams {
  planId: string;
  planName: string;
  actions: PlanActionForIcs[];
  reportingReferenceDates?: string[];
  includeSuggested?: boolean;
  includeDueDates?: boolean;
  includeReportingDates?: boolean;
  includeCompleted?: boolean;
  includeVerifyReminder?: boolean;
  reminderDaysBefore?: number;
  verifyAfterDays?: number;
  baseDate?: string; // YYYY-MM-DD override for deterministic testing
  now?: Date;
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Validates a calendar date strictly (rejects e.g. 2026-02-30 or 2026-13-01). */
export function isValidIsoDate(value: string | null | undefined): value is string {
  if (!value || typeof value !== 'string') return false;
  const trimmed = value.trim().slice(0, 10);
  const match = ISO_DATE_RE.exec(trimmed);
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Adds calendar days in pure UTC (no DST or IST drift). */
export function addCalendarDaysIso(isoDate: string, days: number): string {
  const trimmed = isoDate.trim().slice(0, 10);
  const dt = new Date(`${trimmed}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function toIcsDate(isoDate: string): string {
  return isoDate.trim().slice(0, 10).replace(/-/g, '');
}

function toIcsTimestamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

/** RFC 5545 §3.3.11 text escaping. */
export function escapeIcsText(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/**
 * RFC 5545 §3.1 octet-safe line folding at 75 UTF-8 bytes.
 * Never splits multi-byte UTF-8 characters (such as ₹, हिन्दी, or मराठी glyphs).
 */
export function foldIcsLine(line: string, maxOctets = 75): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= maxOctets) return line;

  const parts: string[] = [];
  let current = '';
  let currentBytes = 0;
  let limit = maxOctets;

  for (const ch of line) {
    const chBytes = encoder.encode(ch).length;
    if (currentBytes + chBytes > limit && current.length > 0) {
      parts.push(current);
      current = ` ${ch}`;
      currentBytes = 1 + chBytes;
      limit = maxOctets;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0) {
    parts.push(current);
  }
  return parts.join('\r\n');
}

function humanizeCategory(cat: string): string {
  return cat
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatInrPlain(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

function clampReminderDays(days?: number): number {
  if (days === undefined || !Number.isFinite(days)) return 3;
  return Math.min(15, Math.max(0, Math.round(days)));
}

function sanitizeUidPart(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 64) || 'event';
}

/**
 * Builds an RFC 5545 compliant iCalendar (.ics) string with CRLF line endings,
 * UTF-8-safe 75-octet folding, stable UIDs, and all-day VALUE=DATE events.
 */
export function buildIcsCalendar(
  events: ScoreSaathiCalendarEvent[],
  options: BuildIcsOptions = {},
): string {
  const calendarName = options.calendarName?.trim() || 'ScoreSaathi Payment Plan';
  const prodId = options.productId?.trim() || '-//ScoreSaathi//Credit Payment Calendar//EN';
  const dtStamp = toIcsTimestamp(options.now ?? new Date());

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:${escapeIcsText(prodId)}`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
    'X-WR-CALDESC:Deterministic payment reminders exported from ScoreSaathi. Confirm exact dues on official lender statements.',
  ];

  // Deduplicate by UID and keep deterministic chronological order
  const seenUids = new Set<string>();
  const validEvents = events
    .filter((ev) => isValidIsoDate(ev.date))
    .filter((ev) => {
      if (seenUids.has(ev.uid)) return false;
      seenUids.add(ev.uid);
      return true;
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.uid.localeCompare(b.uid));

  for (const ev of validEvents) {
    const startDate = toIcsDate(ev.date);
    const endDate = toIcsDate(addCalendarDaysIso(ev.date, 1)); // Exclusive DTEND per RFC 5545
    const reminderDays = clampReminderDays(ev.reminderDaysBefore);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${ev.uid}`);
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(`DTSTART;VALUE=DATE:${startDate}`);
    lines.push(`DTEND;VALUE=DATE:${endDate}`);
    lines.push(`SUMMARY:${escapeIcsText(ev.title)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(ev.description)}`);
    lines.push('STATUS:CONFIRMED');
    lines.push('TRANSP:TRANSPARENT');
    lines.push(`CATEGORIES:${ev.kind === 'REPORTING_REFERENCE' ? 'CREDIT_REFERENCE' : ev.kind === 'VERIFY_REPORT' ? 'CREDIT_VERIFY' : 'FINANCE_PAYMENT'}`);

    if (!ev.completed) {
      lines.push('BEGIN:VALARM');
      lines.push('ACTION:DISPLAY');
      lines.push(`TRIGGER:${reminderDays === 0 ? '-PT0M' : `-P${reminderDays}D`}`);
      lines.push(`DESCRIPTION:${escapeIcsText(`Reminder: ${ev.title}`)}`);
      lines.push('END:VALARM');
    }

    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return `${lines.map((l) => foldIcsLine(l)).join('\r\n')}\r\n`;
}

/**
 * Converts a ScoreSaathi PaymentPlan into structured, privacy-safe calendar events
 * and renders the final RFC 5545 .ics string.
 */
export function buildPlanIcsCalendar(params: BuildPlanCalendarParams): {
  ics: string;
  eventCount: number;
  events: ScoreSaathiCalendarEvent[];
} {
  const includeSuggested = params.includeSuggested ?? true;
  const includeDueDates = params.includeDueDates ?? true;
  const includeReportingDates = params.includeReportingDates ?? true;
  const includeCompleted = params.includeCompleted ?? false;
  const includeVerifyReminder = params.includeVerifyReminder ?? true;
  const dueReminderDays = clampReminderDays(params.reminderDaysBefore ?? 3);
  const verifyDays = Math.min(60, Math.max(7, Math.round(params.verifyAfterDays ?? 30)));

  const events: ScoreSaathiCalendarEvent[] = [];
  const safePlanId = sanitizeUidPart(params.planId);

  for (const action of params.actions) {
    if (action.status === 'SKIPPED') continue;
    const isCompleted = action.status === 'COMPLETED';
    if (isCompleted && !includeCompleted) continue;

    const safeActionId = sanitizeUidPart(action.id);
    const categoryLabel = humanizeCategory(action.stepCategory);
    const amountStr = formatInrPlain(action.recommendedAmount);
    const paidPrefix = isCompleted ? '[Paid] ' : '';

    if (includeSuggested && isValidIsoDate(action.suggestedPaymentDate)) {
      const isOverdue = action.stepCategory === 'OVERDUE_CLEARANCE';
      events.push({
        uid: `scoresaathi-sug-${safeActionId}@scoresaathi.app`,
        date: action.suggestedPaymentDate,
        kind: isOverdue ? 'OVERDUE_ACTION' : 'SUGGESTED_PAYMENT',
        title: `${paidPrefix}Pay ${amountStr} — ${action.lenderName} (${categoryLabel})`,
        description: [
          `Plan: ${params.planName}`,
          `Account: ${action.lenderName} (${action.maskedAccountNumber})`,
          `Planned amount: ${amountStr}`,
          `Step: ${categoryLabel}`,
          action.dueDate ? `Lender due date: ${action.dueDate}` : '',
          '',
          'Exported from ScoreSaathi. Always verify the exact payable amount on your official lender statement.',
        ]
          .filter(Boolean)
          .join('\n'),
        amountInr: action.recommendedAmount,
        reminderDaysBefore: isOverdue ? 0 : 1,
        completed: isCompleted,
      });
    }

    if (includeDueDates && isValidIsoDate(action.dueDate)) {
      events.push({
        uid: `scoresaathi-due-${safeActionId}@scoresaathi.app`,
        date: action.dueDate,
        kind: 'DUE_DATE',
        title: `${paidPrefix}Due Date: ${action.lenderName} (${amountStr})`,
        description: [
          `Official lender due date tracked by ScoreSaathi.`,
          `Account: ${action.lenderName} (${action.maskedAccountNumber})`,
          `Planned amount: ${amountStr}`,
          `Step: ${categoryLabel}`,
          '',
          'Paying 2-3 days early helps avoid payment gateway settlement delays.',
        ].join('\n'),
        amountInr: action.recommendedAmount,
        reminderDaysBefore: dueReminderDays,
        completed: isCompleted,
      });
    }
  }

  if (includeReportingDates) {
    const uniqueRefs = Array.from(
      new Set((params.reportingReferenceDates ?? []).filter((d) => isValidIsoDate(d))),
    ).sort();

    for (const refDate of uniqueRefs) {
      events.push({
        uid: `scoresaathi-rbiref-${safePlanId}-${toIcsDate(refDate)}@scoresaathi.app`,
        date: refDate,
        kind: 'REPORTING_REFERENCE',
        title: 'RBI Reporting Reference Date (ScoreSaathi)',
        description: [
          'Configurable reference date based on RBI weekly incremental reporting directions (effective July 1, 2026: 9th, 16th, 23rd, and last day of month).',
          'Note: Actual lender reporting and credit bureau update timelines vary and are never guaranteed.',
        ].join('\n'),
        reminderDaysBefore: 0,
      });
    }
  }

  if (includeVerifyReminder) {
    const baseIso = isValidIsoDate(params.baseDate)
      ? params.baseDate
      : (params.now ?? new Date()).toISOString().slice(0, 10);
    const verifyDate = addCalendarDaysIso(baseIso, verifyDays);
    events.push({
      uid: `scoresaathi-verify-${safePlanId}-${toIcsDate(verifyDate)}@scoresaathi.app`,
      date: verifyDate,
      kind: 'VERIFY_REPORT',
      title: 'Check & Verify Credit Report (ScoreSaathi)',
      description: [
        `Time to download your latest credit report and upload it to ScoreSaathi to verify which planned payments from "${params.planName}" are reflected.`,
        'Never share bureau passwords or OTPs.',
      ].join('\n'),
      reminderDaysBefore: 0,
    });
  }

  const ics = buildIcsCalendar(events, {
    calendarName: `ScoreSaathi — ${params.planName}`,
    now: params.now,
  });

  return {
    ics,
    eventCount: events.filter((e) => isValidIsoDate(e.date)).length,
    events,
  };
}
