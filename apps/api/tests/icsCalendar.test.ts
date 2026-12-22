import { describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  addCalendarDaysIso,
  buildIcsCalendar,
  buildPlanIcsCalendar,
  escapeIcsText,
  foldIcsLine,
  isValidIsoDate,
  type PlanActionForIcs,
} from '@scoresaathi/shared';
import { createApp } from '../src/app.js';

const sampleActions: PlanActionForIcs[] = [
  {
    id: 'act-1',
    lenderName: 'HDFC Bank, Ltd.',
    maskedAccountNumber: 'XXXX-XXXX-4521',
    stepCategory: 'MANDATORY_MIN_DUE',
    recommendedAmount: 5200,
    dueDate: '2026-12-31',
    suggestedPaymentDate: '2026-12-28',
    reportingReferenceDate: '2026-12-31',
    status: 'PENDING',
  },
  {
    id: 'act-2',
    lenderName: 'ICICI Bank',
    maskedAccountNumber: 'XXXX-XXXX-8890',
    stepCategory: 'UTILISATION_REDUCTION',
    recommendedAmount: 12000,
    dueDate: '2028-02-28',
    suggestedPaymentDate: '2028-02-25',
    status: 'COMPLETED',
  },
  {
    id: 'act-3',
    lenderName: 'Axis Bank',
    maskedAccountNumber: 'PL-XXXX-3319',
    stepCategory: 'MANDATORY_EMI',
    recommendedAmount: 11250,
    dueDate: '2027-01-10',
    suggestedPaymentDate: '2027-01-07',
    status: 'SKIPPED',
  },
];

describe('Feature #4: RFC 5545 One-Tap Phone Calendar Export (.ics)', () => {
  it('1. Validates real ISO calendar dates and rejects impossible dates', () => {
    expect(isValidIsoDate('2026-12-31')).toBe(true);
    expect(isValidIsoDate('2028-02-29')).toBe(true); // leap year
    expect(isValidIsoDate('2026-02-29')).toBe(false); // non-leap year
    expect(isValidIsoDate('2026-02-30')).toBe(false);
    expect(isValidIsoDate('2026-13-01')).toBe(false);
    expect(isValidIsoDate('not-a-date')).toBe(false);
  });

  it('2. Rolls dates accurately across year-end and leap years', () => {
    expect(addCalendarDaysIso('2026-12-31', 1)).toBe('2027-01-01');
    expect(addCalendarDaysIso('2028-02-28', 1)).toBe('2028-02-29');
    expect(addCalendarDaysIso('2028-02-29', 1)).toBe('2028-03-01');
  });

  it('3. Escapes commas, semicolons, backslashes, and newlines per RFC 5545', () => {
    expect(escapeIcsText('HDFC Bank, Ltd.; Pune\\India\nLine2')).toBe(
      'HDFC Bank\\, Ltd.\\; Pune\\\\India\\nLine2',
    );
  });

  it('4. Folds lines strictly at <= 75 UTF-8 octets without corrupting ₹ or Devanagari chars', () => {
    const longLine = `DESCRIPTION:${'Pay ₹12,500 on HDFC क्रेडिट कार्ड — वेळेवर पेमेंट करा! '.repeat(5)}`;
    const folded = foldIcsLine(longLine);
    const physicalLines = folded.split('\r\n');
    expect(physicalLines.length).toBeGreaterThan(1);
    for (const part of physicalLines) {
      expect(Buffer.byteLength(part, 'utf8')).toBeLessThanOrEqual(75);
    }
    // Continuation lines start with a single space and round-trip cleanly
    expect(physicalLines.slice(1).every((p) => p.startsWith(' '))).toBe(true);
    const unfolded = physicalLines[0] + physicalLines.slice(1).map((p) => p.slice(1)).join('');
    expect(unfolded).toBe(longLine);
  });

  it('5. Outputs valid RFC 5545 envelope with strict CRLF endings (no bare LF)', () => {
    const { ics } = buildPlanIcsCalendar({
      planId: 'plan-1',
      planName: 'December Recovery Plan',
      actions: sampleActions,
      reportingReferenceDates: ['2026-12-23', '2026-12-31'],
      baseDate: '2026-12-20',
      now: new Date('2026-12-20T10:00:00Z'),
    });

    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('VERSION:2.0\r\n');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261231\r\n');
    expect(ics).toContain('DTEND;VALUE=DATE:20270101\r\n'); // exclusive year-end rollover!
    expect(ics.replace(/\r\n/g, '')).not.toContain('\n');
  });

  it('6. Excludes COMPLETED by default and always excludes SKIPPED; adds [Paid] without alarm when included', () => {
    const defaultExport = buildPlanIcsCalendar({
      planId: 'plan-1',
      planName: 'Test Plan',
      actions: sampleActions,
      includeReportingDates: false,
      includeVerifyReminder: false,
    });
    expect(defaultExport.eventCount).toBe(2); // act-1 suggested + act-1 due
    expect(defaultExport.ics).not.toContain('ICICI Bank');
    expect(defaultExport.ics).not.toContain('Axis Bank');

    const withPaid = buildPlanIcsCalendar({
      planId: 'plan-1',
      planName: 'Test Plan',
      actions: sampleActions,
      includeCompleted: true,
      includeReportingDates: false,
      includeVerifyReminder: false,
    });
    expect(withPaid.eventCount).toBe(4);
    expect(withPaid.ics).toContain('[Paid]');
    expect(withPaid.ics).toContain('DTSTART;VALUE=DATE:20280228\r\n');
    expect(withPaid.ics).toContain('DTEND;VALUE=DATE:20280229\r\n'); // leap year!
    // Only 2 VALARMs (for act-1 pending suggested & due), NOT for completed act-2
    const alarmMatches = withPaid.ics.match(/BEGIN:VALARM/g) ?? [];
    expect(alarmMatches).toHaveLength(2);
  });

  it('7. Produces deterministic identical UIDs across repeated exports', () => {
    const a = buildPlanIcsCalendar({
      planId: 'plan-xyz',
      planName: 'My Plan',
      actions: [sampleActions[0]],
      reportingReferenceDates: ['2026-12-31'],
      baseDate: '2026-12-20',
      now: new Date('2026-12-20T00:00:00Z'),
    });
    const b = buildPlanIcsCalendar({
      planId: 'plan-xyz',
      planName: 'My Plan',
      actions: [sampleActions[0]],
      reportingReferenceDates: ['2026-12-31'],
      baseDate: '2026-12-20',
      now: new Date('2026-12-25T00:00:00Z'),
    });
    expect(a.events.map((e) => e.uid)).toEqual(b.events.map((e) => e.uid));
  });

  it('8. Deduplicates identical UIDs and skips invalid event dates safely', () => {
    const ics = buildIcsCalendar([
      { uid: 'dup-1@scoresaathi.app', date: '2026-12-25', kind: 'DUE_DATE', title: 'First', description: 'A' },
      { uid: 'dup-1@scoresaathi.app', date: '2026-12-26', kind: 'DUE_DATE', title: 'Dup', description: 'B' },
      { uid: 'bad@scoresaathi.app', date: '2026-02-30', kind: 'DUE_DATE', title: 'Invalid', description: 'C' },
    ]);
    const events = ics.match(/BEGIN:VEVENT/g) ?? [];
    expect(events).toHaveLength(1);
    expect(ics).toContain('SUMMARY:First');
  });

  it('9. Applies custom reminderDaysBefore accurately (clamped to [0, 15])', () => {
    const { ics } = buildPlanIcsCalendar({
      planId: 'p1',
      planName: 'Plan',
      actions: [sampleActions[0]],
      includeSuggested: false,
      includeReportingDates: false,
      includeVerifyReminder: false,
      reminderDaysBefore: 5,
    });
    expect(ics).toContain('TRIGGER:-P5D\r\n');
  });

  it('10. Protects GET /api/plans/:id/calendar.ics behind authentication (401)', async () => {
    const app = createApp();
    const res = await request(app).get('/api/plans/00000000-0000-4000-8000-000000003001/calendar.ics');
    expect(res.status).toBe(401);
  });
});
