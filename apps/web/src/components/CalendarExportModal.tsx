import React, { useMemo, useState } from 'react';
import { CalendarPlus, Download, Info } from 'lucide-react';
import {
  buildPlanIcsCalendar,
  type PlanActionForIcs,
} from '@scoresaathi/shared';
import { AlertBanner, Button, Modal } from './ui';
import { SelectDropdown, ToggleSwitch } from './SelectDropdown';
import { useToast } from '../context/ToastContext';

export interface ExportablePlanData {
  id: string;
  name: string;
  planningStartDate?: string;
  actions: PlanActionForIcs[];
  reportingReferenceDates?: string[];
}

export function triggerIcsDownload(icsContent: string, filename: string): void {
  const safeName = filename.toLowerCase().endsWith('.ics') ? filename : `${filename}.ics`;
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = safeName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const REMINDER_OPTIONS = [
  { value: '1', label: '1 day before due date' },
  { value: '2', label: '2 days before due date' },
  { value: '3', label: '3 days before due date' },
  { value: '5', label: '5 days before due date' },
  { value: '7', label: '7 days before due date' },
];

export const CalendarExportModal: React.FC<{
  open: boolean;
  onClose: () => void;
  plan: ExportablePlanData | null;
  defaultReminderDays?: number;
}> = ({ open, onClose, plan, defaultReminderDays = 3 }) => {
  const { showToast } = useToast();
  const [includeSuggested, setIncludeSuggested] = useState(true);
  const [includeDueDates, setIncludeDueDates] = useState(true);
  const [includeReportingDates, setIncludeReportingDates] = useState(true);
  const [includeCompleted, setIncludeCompleted] = useState(false);
  const [includeVerifyReminder, setIncludeVerifyReminder] = useState(true);
  const [reminderDays, setReminderDays] = useState(String(defaultReminderDays || 3));

  const preview = useMemo(() => {
    if (!plan) return { ics: '', eventCount: 0 };
    return buildPlanIcsCalendar({
      planId: plan.id,
      planName: plan.name,
      actions: plan.actions,
      reportingReferenceDates: plan.reportingReferenceDates ?? [],
      includeSuggested,
      includeDueDates,
      includeReportingDates,
      includeCompleted,
      includeVerifyReminder,
      reminderDaysBefore: Number(reminderDays) || 3,
      baseDate: plan.planningStartDate,
    });
  }, [
    plan,
    includeSuggested,
    includeDueDates,
    includeReportingDates,
    includeCompleted,
    includeVerifyReminder,
    reminderDays,
  ]);

  const handleDownload = () => {
    if (!plan || preview.eventCount === 0) {
      showToast('Select at least one event type to export.', 'error');
      return;
    }
    const slug =
      plan.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40) || 'payment-plan';
    triggerIcsDownload(preview.ics, `scoresaathi-${slug}.ics`);
    showToast(`Downloaded ${preview.eventCount} calendar event(s) (.ics).`, 'success');
    onClose();
  };

  return (
    <Modal open={open} title="Sync to Phone Calendar (.ics)" onClose={onClose}>
      <div className="stack-md">
        <p style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
          Export your payment reminders straight to <strong>Google Calendar</strong>, <strong>Apple Calendar</strong>, or <strong>Outlook</strong> — so you never have to remember a date. Re-importing updates existing events without duplicates.
        </p>

        <div className="stack-sm">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: 10, background: 'var(--color-bg-app)', border: '1px solid var(--color-border)' }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: 13 }}>Suggested payment dates</div>
              <div style={{ fontSize: 11.5, color: 'var(--color-text-muted)' }}>1-day advance reminder with exact ₹ amount</div>
            </div>
            <ToggleSwitch
              checked={includeSuggested}
              onChange={() => setIncludeSuggested((v) => !v)}
              ariaLabel="Include suggested payment dates"
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: 10, background: 'var(--color-bg-app)', border: '1px solid var(--color-border)' }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: 13 }}>Official lender due dates</div>
              <div style={{ fontSize: 11.5, color: 'var(--color-text-muted)' }}>Custom alert lead time before each due date</div>
            </div>
            <ToggleSwitch
              checked={includeDueDates}
              onChange={() => setIncludeDueDates((v) => !v)}
              ariaLabel="Include official lender due dates"
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: 10, background: 'var(--color-bg-app)', border: '1px solid var(--color-border)' }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: 13 }}>RBI reporting reference dates</div>
              <div style={{ fontSize: 11.5, color: 'var(--color-text-muted)' }}>Weekly cycle reference (9th, 16th, 23rd, month-end)</div>
            </div>
            <ToggleSwitch
              checked={includeReportingDates}
              onChange={() => setIncludeReportingDates((v) => !v)}
              ariaLabel="Include RBI reporting reference dates"
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: 10, background: 'var(--color-bg-app)', border: '1px solid var(--color-border)' }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: 13 }}>30-day report verification check-in</div>
              <div style={{ fontSize: 11.5, color: 'var(--color-text-muted)' }}>Reminds you to re-upload & verify changes</div>
            </div>
            <ToggleSwitch
              checked={includeVerifyReminder}
              onChange={() => setIncludeVerifyReminder((v) => !v)}
              ariaLabel="Include 30-day verification reminder"
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: 10, background: 'var(--color-bg-app)', border: '1px solid var(--color-border)' }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: 13 }}>Include already-paid items</div>
              <div style={{ fontSize: 11.5, color: 'var(--color-text-muted)' }}>Labelled [Paid] with no reminder alarm</div>
            </div>
            <ToggleSwitch
              checked={includeCompleted}
              onChange={() => setIncludeCompleted((v) => !v)}
              ariaLabel="Include completed actions"
            />
          </div>
        </div>

        {includeDueDates && (
          <div className="field-group">
            <label className="field-label">Reminder alert timing for due dates</label>
            <SelectDropdown
              ariaLabel="Reminder alert timing"
              value={reminderDays}
              onChange={setReminderDays}
              options={REMINDER_OPTIONS}
            />
          </div>
        )}

        <AlertBanner tone="info">
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 12 }}>
            <Info size={15} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>
              <strong>How to import:</strong> Open the downloaded <code>.ics</code> file on iPhone/Mac/Outlook, or go to Google Calendar → Settings → Import & Export. Only masked account tails are included (never PAN or full numbers).
            </span>
          </div>
        </AlertBanner>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', paddingTop: 4 }}>
          <span style={{ fontSize: 12.5, color: 'var(--color-text-secondary)' }}>
            Ready to export: <strong className="num">{preview.eventCount}</strong> event(s)
          </span>
          <div style={{ display: 'flex', gap: 10 }}>
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button variant="teal" onClick={handleDownload} disabled={preview.eventCount === 0}>
              <Download size={15} /> Download .ics
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
};

export const CalendarSyncButton: React.FC<{
  onClick: () => void;
  disabled?: boolean;
  label?: string;
  size?: 'sm' | 'md';
}> = ({ onClick, disabled, label = 'Sync to Phone Calendar', size = 'md' }) => (
  <Button variant="teal" size={size} onClick={onClick} disabled={disabled}>
    <CalendarPlus size={15} /> {label}
  </Button>
);
