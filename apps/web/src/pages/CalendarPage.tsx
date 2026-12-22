import React, { useEffect, useState } from 'react';
import { Bell, CalendarClock, CalendarPlus, CheckCircle2, Info } from 'lucide-react';
import {
  buildIcsCalendar,
  RBI_REPORTING_DEFAULTS,
  type PlanActionForIcs,
} from '@scoresaathi/shared';
import { AlertBanner, Badge, Button, Card, LoadingScreen } from '../components/ui';
import {
  CalendarExportModal,
  CalendarSyncButton,
  triggerIcsDownload,
  type ExportablePlanData,
} from '../components/CalendarExportModal';
import { useToast } from '../context/ToastContext';
import { api, extractApiError } from '../services/api';
import { formatDate, formatInr, humanizeEnum } from '../utils/format';

interface CalendarEvent {
  id: string;
  title: string;
  date: string;
  kind: 'DUE' | 'SUGGESTED' | 'REPORTING_REF' | 'COMPLETED';
  amount?: number;
  meta: string;
}

export const CalendarPage: React.FC = () => {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [exportPlan, setExportPlan] = useState<ExportablePlanData | null>(null);
  const [showExport, setShowExport] = useState(false);
  const [notifications, setNotifications] = useState<Array<{ id: string; title: string; message: string; isRead: boolean; referenceDate: string | null }>>([]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [plansRes, notifRes] = await Promise.all([api.get('/plans'), api.get('/notifications')]);
        if (!active) return;

        setNotifications(notifRes.data?.data?.items ?? []);
        const built: CalendarEvent[] = [];

        const latestPlanId = plansRes.data?.data?.[0]?.id;
        if (latestPlanId) {
          const detail = await api.get(`/plans/${latestPlanId}`);
          const planData = detail.data?.data;
          const actions = (planData?.actions ?? []) as PlanActionForIcs[];
          const refDates: string[] = planData?.snapshot?.reportingReferenceDates ?? [];

          setExportPlan({
            id: planData.id,
            name: planData.name,
            planningStartDate: planData.planningStartDate,
            actions,
            reportingReferenceDates: refDates,
          });

          for (const a of actions) {
            built.push({
              id: `sug-${a.id}`,
              title: `${a.lenderName} — ${humanizeEnum(a.stepCategory)}`,
              date: a.suggestedPaymentDate,
              kind: a.status === 'COMPLETED' ? 'COMPLETED' : 'SUGGESTED',
              amount: a.recommendedAmount,
              meta: `Suggested payment date • ${a.maskedAccountNumber}`,
            });
            if (a.dueDate) {
              built.push({
                id: `due-${a.id}`,
                title: `${a.lenderName} — Lender Due Date`,
                date: a.dueDate,
                kind: 'DUE',
                amount: a.recommendedAmount,
                meta: `Official due date • ${a.maskedAccountNumber}`,
              });
            }
          }

          for (const d of refDates) {
            built.push({
              id: `ref-${d}`,
              title: 'RBI Reporting Reference Date',
              date: d,
              kind: 'REPORTING_REF',
              meta: 'Weekly incremental cycle reference (actual lender posting varies)',
            });
          }
        }

        built.sort((a, b) => a.date.localeCompare(b.date));
        setEvents(built);
      } catch (err) {
        if (active) setError(extractApiError(err));
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <LoadingScreen />;

  return (
    <div className="stack-lg">
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Payment Calendar & Reminders</h1>
          <p className="page-subtitle">
            Track upcoming EMI/card due dates, suggested payment windows, and configurable RBI reporting reference dates.
          </p>
        </div>
        {exportPlan && (
          <CalendarSyncButton
            onClick={() => setShowExport(true)}
            label="Sync to Phone Calendar (.ics)"
          />
        )}
      </div>

      {error && <AlertBanner tone="danger">{error}</AlertBanner>}

      <AlertBanner tone="info" title={RBI_REPORTING_DEFAULTS.WEEKLY_SCHEDULE.name}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
          <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>
            {RBI_REPORTING_DEFAULTS.WEEKLY_SCHEDULE.disclaimer} ({RBI_REPORTING_DEFAULTS.WEEKLY_SCHEDULE.circularRef})
          </span>
        </div>
      </AlertBanner>

      <div className="grid-2">
        <Card title="Upcoming Schedule" subtitle="Ordered chronologically from your active payment plan">
          {events.length === 0 ? (
            <p style={{ color: 'var(--color-text-muted)', fontSize: 13.5 }}>
              Generate a payment plan to populate your payment calendar.
            </p>
          ) : (
            <div className="stack-sm">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '12px 14px',
                    borderRadius: 12,
                    border: '1px solid var(--color-border)',
                    background: ev.kind === 'REPORTING_REF' ? 'var(--color-bg-active)' : 'var(--color-bg-surface)',
                  }}
                >
                  <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                    {ev.kind === 'COMPLETED' ? (
                      <CheckCircle2 size={18} color="var(--color-teal-500)" style={{ marginTop: 2 }} />
                    ) : (
                      <CalendarClock size={18} color={ev.kind === 'DUE' ? 'var(--color-warning-main)' : 'var(--color-link)'} style={{ marginTop: 2 }} />
                    )}
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13.5 }}>{ev.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{ev.meta}</div>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div className="num" style={{ fontSize: 12.5, fontWeight: 700 }}>{formatDate(ev.date)}</div>
                    {ev.amount !== undefined && <div className="num" style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{formatInr(ev.amount)}</div>}
                    <div style={{ marginTop: 3, display: 'flex', gap: 6, justifyContent: 'flex-end', alignItems: 'center' }}>
                      <Badge
                        tone={
                          ev.kind === 'COMPLETED'
                            ? 'success'
                            : ev.kind === 'DUE'
                              ? 'warning'
                              : ev.kind === 'REPORTING_REF'
                                ? 'info'
                                : 'neutral'
                        }
                      >
                        {ev.kind === 'COMPLETED'
                          ? 'Paid'
                          : ev.kind === 'DUE'
                            ? 'Due'
                            : ev.kind === 'REPORTING_REF'
                              ? 'RBI Ref'
                              : 'Suggested'}
                      </Badge>
                      {ev.kind !== 'COMPLETED' && (
                        <button
                          type="button"
                          title="Add this single event to calendar (.ics)"
                          aria-label={`Export ${ev.title} to calendar`}
                          onClick={() => {
                            const ics = buildIcsCalendar([
                              {
                                uid: `scoresaathi-single-${ev.id}@scoresaathi.app`,
                                date: ev.date,
                                kind: ev.kind === 'DUE' ? 'DUE_DATE' : ev.kind === 'REPORTING_REF' ? 'REPORTING_REFERENCE' : 'SUGGESTED_PAYMENT',
                                title: ev.amount !== undefined ? `${ev.title} (${formatInr(ev.amount)})` : ev.title,
                                description: `${ev.meta}\nExported from ScoreSaathi.`,
                                reminderDaysBefore: ev.kind === 'DUE' ? 3 : 1,
                              },
                            ]);
                            triggerIcsDownload(ics, `scoresaathi-${ev.date}.ics`);
                            showToast('Event downloaded (.ics).', 'success');
                          }}
                          style={{
                            background: 'none',
                            border: '1px solid var(--color-border)',
                            borderRadius: 6,
                            padding: 3,
                            cursor: 'pointer',
                            color: 'var(--color-link)',
                            display: 'inline-flex',
                            alignItems: 'center',
                          }}
                        >
                          <CalendarPlus size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="In-App Notification History" subtitle="Background reminder feed (email/SMS adapter ready)">
          {notifications.length === 0 ? (
            <p style={{ color: 'var(--color-text-muted)', fontSize: 13.5 }}>No reminders logged yet.</p>
          ) : (
            <div className="stack-sm">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  style={{
                    padding: '12px 14px',
                    borderRadius: 12,
                    border: '1px solid var(--color-border)',
                    background: n.isRead ? 'var(--color-bg-surface)' : 'var(--color-info-bg)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <Bell size={14} color="var(--color-link)" />
                    <strong style={{ fontSize: 13.5 }}>{n.title}</strong>
                  </div>
                  <p style={{ fontSize: 12.5, color: 'var(--color-text-secondary)' }}>{n.message}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
      <CalendarExportModal
        open={showExport}
        onClose={() => setShowExport(false)}
        plan={exportPlan}
      />
    </div>
  );
};
