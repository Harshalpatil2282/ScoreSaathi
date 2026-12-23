import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarCheck2,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  ShieldCheck,
  WalletCards,
} from 'lucide-react';
import {
  buildPaydaySplitChecklist,
  type PaydayActionInput,
  type PaydayChecklistItem,
} from '@scoresaathi/shared';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  EmptyState,
  LoadingScreen,
  ProgressBar,
  StatCard,
} from '../components/ui';
import { SelectDropdown } from '../components/SelectDropdown';
import { useToast } from '../context/ToastContext';
import { api, extractApiError } from '../services/api';
import { formatDate, formatInr, getPriorityTone, humanizeEnum } from '../utils/format';

interface PlanOption {
  id: string;
  name: string;
  monthlyBudget: number;
  mandatoryTotal: number;
  isBudgetSufficient: boolean;
  shortfallAmount: number;
}

const SALARY_DAY_OPTIONS = Array.from({ length: 31 }, (_, i) => {
  const day = i + 1;
  const suffix = day % 10 === 1 && day !== 11 ? 'st' : day % 10 === 2 && day !== 12 ? 'nd' : day % 10 === 3 && day !== 13 ? 'rd' : 'th';
  return {
    value: String(day),
    label: `${day}${suffix} of every month`,
    description: day >= 29 ? 'Clamps safely to Feb 28/29 in short months' : undefined,
  };
});

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export const PaydaySplitPage: React.FC = () => {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [savingSalaryDay, setSavingSalaryDay] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [plans, setPlans] = useState<PlanOption[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [planDetail, setPlanDetail] = useState<{
    id: string;
    name: string;
    monthlyBudget: number;
    mandatoryTotal: number;
    isBudgetSufficient: boolean;
    shortfallAmount: number;
    actions: PaydayActionInput[];
  } | null>(null);

  const [salaryDay, setSalaryDay] = useState<number>(1);
  const [savedSalaryDay, setSavedSalaryDay] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadPlan = async (planId: string) => {
    const detail = await api.get(`/plans/${planId}`);
    const p = detail.data?.data;
    if (p) {
      setPlanDetail({
        id: p.id,
        name: p.name,
        monthlyBudget: p.monthlyBudget,
        mandatoryTotal: p.mandatoryTotal,
        isBudgetSufficient: p.isBudgetSufficient,
        shortfallAmount: p.shortfallAmount,
        actions: p.actions ?? [],
      });
    }
  };

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      try {
        setLoading(true);
        const [plansRes, userRes] = await Promise.all([api.get('/plans'), api.get('/users/me')]);
        if (!active) return;

        const savedDay = userRes.data?.data?.profile?.salaryDayOfMonth ?? null;
        setSavedSalaryDay(savedDay);
        if (savedDay) setSalaryDay(savedDay);

        const list: PlanOption[] = plansRes.data?.data ?? [];
        setPlans(list);
        if (list.length > 0) {
          setSelectedPlanId(list[0].id);
          await loadPlan(list[0].id);
        }
      } catch (err) {
        if (active) setError(extractApiError(err));
      } finally {
        if (active) setLoading(false);
      }
    };
    void bootstrap();
    return () => {
      active = false;
    };
  }, []);

  const handlePlanChange = async (planId: string) => {
    setSelectedPlanId(planId);
    try {
      await loadPlan(planId);
    } catch (err) {
      showToast(extractApiError(err), 'error');
    }
  };

  const handleSaveSalaryDay = async () => {
    setSavingSalaryDay(true);
    try {
      await api.patch('/users/me', { salaryDayOfMonth: salaryDay });
      setSavedSalaryDay(salaryDay);
      showToast(`Saved salary day (${salaryDay}) to your profile.`, 'success');
    } catch (err) {
      showToast(extractApiError(err), 'error');
    } finally {
      setSavingSalaryDay(false);
    }
  };

  const split = useMemo(() => {
    if (!planDetail) return null;
    return buildPaydaySplitChecklist({
      planName: planDetail.name,
      monthlyBudget: planDetail.monthlyBudget,
      mandatoryTotal: planDetail.mandatoryTotal,
      isBudgetSufficient: planDetail.isBudgetSufficient,
      shortfallAmount: planDetail.shortfallAmount,
      salaryDayOfMonth: salaryDay,
      actions: planDetail.actions,
    });
  }, [planDetail, salaryDay]);

  const toggleActionPaid = async (item: PaydayChecklistItem) => {
    if (!planDetail) return;
    const nextStatus = item.status === 'COMPLETED' ? 'PENDING' : 'COMPLETED';
    try {
      await api.patch(`/plans/${planDetail.id}/actions/${item.id}`, {
        status: nextStatus,
      });
      setPlanDetail((prev) =>
        prev
          ? {
              ...prev,
              actions: prev.actions.map((a) =>
                a.id === item.id
                  ? {
                      ...a,
                      status: nextStatus,
                      actualPaidAmount: nextStatus === 'COMPLETED' ? a.recommendedAmount : null,
                    }
                  : a,
              ),
            }
          : prev,
      );
      showToast(`Marked ${item.lenderName} payment as ${nextStatus === 'COMPLETED' ? 'paid' : 'pending'}.`, 'success');
    } catch (err) {
      showToast(extractApiError(err), 'error');
    }
  };

  const handleCopyAmount = async (item: PaydayChecklistItem) => {
    const rawAmount = item.remainingToPay > 0 ? item.remainingToPay : item.recommendedAmount;
    const ok = await copyToClipboard(String(rawAmount));
    if (ok) {
      setCopiedId(item.id);
      showToast(`Copied ₹${rawAmount.toLocaleString('en-IN')} for quick UPI/NetBanking paste.`, 'success');
      setTimeout(() => setCopiedId(null), 1800);
    }
  };

  const handleCopyFullChecklist = async () => {
    if (!split) return;
    const ok = await copyToClipboard(split.copySummaryText);
    if (ok) {
      showToast('Copied full Payday Split checklist to clipboard.', 'success');
    } else {
      showToast('Could not access clipboard on this browser.', 'error');
    }
  };

  if (loading) return <LoadingScreen label="Building your Payday Split Checklist…" />;

  if (error) {
    return <AlertBanner tone="danger" title="Could not load Payday Split">{error}</AlertBanner>;
  }

  if (plans.length === 0 || !planDetail || !split) {
    return (
      <div>
        <div className="page-header">
          <div>
            <h1 className="page-title">Payday Split Checklist</h1>
            <p className="page-subtitle">Settle your entire month’s credit plan in 2 minutes on salary day.</p>
          </div>
        </div>
        <Card>
          <EmptyState
            icon={<WalletCards size={24} />}
            title="No payment plan yet"
            description="Generate a budget-based payment plan first, and ScoreSaathi will automatically convert it into a simple Payday Split Checklist."
            action={
              <Link to="/planner">
                <Button>Open Payment Planner</Button>
              </Link>
            }
          />
        </Card>
      </div>
    );
  }

  const salaryDayChanged = savedSalaryDay !== salaryDay;

  return (
    <div className="stack-lg">
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Payday Split Checklist</h1>
          <p className="page-subtitle">
            One calm 2-minute checklist on salary day — copy exact amounts, tick off payments, and forget due dates for 30 days.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          {plans.length > 1 && (
            <SelectDropdown
              ariaLabel="Select payment plan"
              width={290}
              value={selectedPlanId}
              onChange={(val) => void handlePlanChange(val)}
              options={plans.map((p) => ({
                value: p.id,
                label: p.name,
                description: `Budget: ${formatInr(p.monthlyBudget)}`,
              }))}
            />
          )}
          <Button variant="teal" onClick={() => void handleCopyFullChecklist()}>
            <Copy size={15} /> Copy Checklist
          </Button>
        </div>
      </div>

      {/* Salary Day Selector Strip */}
      <Card
        title="Your Salary-Date Auto-Pilot"
        subtitle={`Active salary cycle: ${formatDate(split.currentPaydayDate)} → ${formatDate(split.cycleEndDate)} (${split.daysUntilNextPayday} day(s) until next payday)`}
        action={
          <Badge tone={split.reconciled ? 'success' : 'warning'}>
            <ShieldCheck size={12} /> {split.reconciled ? 'Exact ₹ Reconciled' : 'Check Totals'}
          </Badge>
        }
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'end' }}>
          <div style={{ width: 260, maxWidth: '100%' }}>
            <label className="field-label" style={{ display: 'block', marginBottom: 6 }}>
              When does your salary arrive?
            </label>
            <SelectDropdown
              ariaLabel="Salary day of month"
              value={String(salaryDay)}
              onChange={(val) => setSalaryDay(Number(val))}
              options={SALARY_DAY_OPTIONS}
            />
          </div>
          <Button
            variant={salaryDayChanged ? 'primary' : 'secondary'}
            onClick={() => void handleSaveSalaryDay()}
            disabled={savingSalaryDay || !salaryDayChanged}
          >
            <CalendarCheck2 size={15} />
            {savingSalaryDay ? 'Saving…' : salaryDayChanged ? 'Save as default' : 'Saved'}
          </Button>
        </div>
      </Card>

      {split.warnings.length > 0 && (
        <AlertBanner tone={split.isBudgetSufficient ? 'info' : 'danger'} title={split.isBudgetSufficient ? 'Note' : 'Budget Shortfall Alert'}>
          <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
            {split.warnings.map((w, idx) => (
              <li key={idx}>{w}</li>
            ))}
          </ul>
        </AlertBanner>
      )}

      {/* KPI Strip */}
      <div className="grid-4">
        <StatCard
          label="Still to Transfer"
          value={formatInr(split.totalRemainingToPay)}
          meta={`Of ${formatInr(split.totalPlannedActive)} active planned`}
        />
        <StatCard
          label="Already Paid"
          value={formatInr(split.totalAlreadyPaid)}
          meta={`${split.completionPct}% complete`}
        />
        <StatCard
          label="Pay Immediately (Bucket 1)"
          value={formatInr(split.buckets[0]?.totalRemaining ?? 0)}
          meta={`${split.buckets[0]?.pendingCount ?? 0} pending action(s)`}
        />
        <StatCard
          label="Safe Leftover Buffer"
          value={formatInr(split.unallocatedBudgetBuffer)}
          meta={`From ${formatInr(split.monthlyBudget)} monthly budget`}
        />
      </div>

      {/* Completion Progress Bar */}
      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 8 }}>
          <span style={{ fontWeight: 600 }}>Monthly Payday Execution Progress</span>
          <span className="num" style={{ fontWeight: 700 }}>{split.completionPct}%</span>
        </div>
        <ProgressBar valuePct={split.completionPct} tone={split.completionPct === 100 ? 'teal' : 'navy'} height={10} />
      </Card>

      {/* 3 Buckets */}
      <div className="stack-md">
        {split.buckets.map((bucket) => (
          <Card
            key={bucket.key}
            title={bucket.title}
            subtitle={bucket.subtitle}
            action={
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 11, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Remaining
                </div>
                <div className="num" style={{ fontFamily: 'var(--font-display)', fontSize: 18, fontWeight: 800 }}>
                  {formatInr(bucket.totalRemaining)}
                </div>
              </div>
            }
          >
            {bucket.items.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--color-text-muted)', padding: '6px 0' }}>
                Nothing scheduled in this bucket.
              </div>
            ) : (
              <div className="stack-sm">
                {bucket.items.map((item) => {
                  const isPaid = item.status === 'COMPLETED';
                  return (
                    <div
                      key={item.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 12,
                        padding: '13px 15px',
                        borderRadius: 12,
                        border: '1px solid var(--color-border)',
                        background: isPaid ? 'var(--color-success-bg)' : 'var(--color-bg-app)',
                        opacity: isPaid ? 0.85 : 1,
                      }}
                    >
                      <div style={{ minWidth: 200, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: 14, textDecoration: isPaid ? 'line-through' : 'none' }}>
                            {item.lenderName}
                          </strong>
                          <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                            {item.maskedAccountNumber}
                          </span>
                          <Badge tone={getPriorityTone(item.priority)}>
                            {humanizeEnum(item.stepCategory)}
                          </Badge>
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 4 }}>
                          {item.timingNote}
                          {item.dueDate ? ` • Due ${formatDate(item.dueDate)}` : ''}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <div style={{ textAlign: 'right', marginRight: 4 }}>
                          <div className="num" style={{ fontSize: 16, fontWeight: 800 }}>
                            {formatInr(isPaid ? item.recommendedAmount : item.remainingToPay)}
                          </div>
                          {item.status === 'PARTIAL' && (
                            <div style={{ fontSize: 11, color: 'var(--color-warning-text)' }}>
                              Paid {formatInr(item.alreadyPaidAmount)} of {formatInr(item.recommendedAmount)}
                            </div>
                          )}
                        </div>

                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void handleCopyAmount(item)}
                          title="Copy exact numeric amount for UPI/NetBanking"
                        >
                          {copiedId === item.id ? <Check size={14} /> : <ClipboardCheck size={14} />}
                          {copiedId === item.id ? 'Copied' : 'Copy ₹'}
                        </Button>

                        <Button
                          variant={isPaid ? 'teal' : 'primary'}
                          size="sm"
                          onClick={() => void toggleActionPaid(item)}
                        >
                          <CheckCircle2 size={14} /> {isPaid ? 'Paid' : 'Mark Paid'}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
};
