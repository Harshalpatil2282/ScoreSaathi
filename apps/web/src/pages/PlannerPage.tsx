import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Link } from 'react-router-dom';
import { CalendarCheck2, CheckCircle2, Sparkles, WalletCards } from 'lucide-react';
import { MANDATORY_DISCLAIMERS } from '@scoresaathi/shared';
import { AlertBanner, Badge, Button, Card, LoadingScreen, StatCard } from '../components/ui';
import { CalendarExportModal, CalendarSyncButton } from '../components/CalendarExportModal';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { SelectDropdown } from '../components/SelectDropdown';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { api, extractApiError } from '../services/api';
import { formatDate, formatInr, formatPct, getPriorityTone, humanizeEnum } from '../utils/format';

interface PlanAction {
  id: string;
  lenderName: string;
  maskedAccountNumber: string;
  accountType: string;
  stepCategory: string;
  sequenceOrder: number;
  recommendedAmount: number;
  balanceBefore: number;
  remainingBalanceAfter: number;
  utilisationBeforePct: number | null;
  expectedUtilisationAfterPct: number | null;
  dueDate: string | null;
  suggestedPaymentDate: string;
  reportingReferenceDate: string | null;
  priority: string;
  reason: string;
  status: 'PENDING' | 'COMPLETED' | 'PARTIAL' | 'SKIPPED';
}

interface PaymentPlanDetail {
  id: string;
  name: string;
  monthlyBudget: number;
  targetUtilisationPct: number;
  mandatoryTotal: number;
  surplusAfterMandatory: number;
  isBudgetSufficient: boolean;
  shortfallAmount: number;
  totalPlannedPayment: number;
  unallocatedAmount: number;
  currentCardUtilisationPct: number | null;
  projectedCardUtilisationPct: number | null;
  projectedTotalOutstanding: number;
  warnings: string[];
  planningStartDate: string;
  reportingReferenceDates?: string[];
  snapshot?: { reportingReferenceDates?: string[] } | null;
  actions: PlanAction[];
}

export const PlannerPage: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [explaining, setExplaining] = useState(false);
  const [aiExplanation, setAiExplanation] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [budget, setBudget] = useState<string>(user?.monthlyBudgetInr ? String(user.monthlyBudgetInr) : '35000');
  const [targetUtil, setTargetUtil] = useState<string>(String(user?.targetUtilisationPct ?? 30));
  const [planName, setPlanName] = useState<string>('Monthly Repayment Plan');
  const [activePlan, setActivePlan] = useState<PaymentPlanDetail | null>(null);
  const [savedPlans, setSavedPlans] = useState<Array<{ id: string; name: string; monthlyBudget: number; createdAt: string }>>([]);
  const [showCalendarExport, setShowCalendarExport] = useState(false);

  const loadPlans = async (selectId?: string) => {
    try {
      setLoading(true);
      const res = await api.get('/plans');
      const list = res.data?.data ?? [];
      setSavedPlans(list);
      const targetId = selectId || list[0]?.id;
      if (targetId) {
        const detail = await api.get(`/plans/${targetId}`);
        setActivePlan(detail.data?.data ?? null);
      }
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPlans();
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericBudget = Number(budget);
    const numericTarget = Number(targetUtil);
    if (!Number.isFinite(numericBudget) || numericBudget <= 0) {
      setError('Enter a valid monthly repayment budget greater than ₹0.');
      return;
    }
    setError(null);
    setAiExplanation(null);
    setGenerating(true);
    try {
      const res = await api.post('/plans', {
        name: planName.trim() || `₹${numericBudget.toLocaleString('en-IN')} Plan`,
        monthlyBudget: numericBudget,
        targetUtilisationPct: numericTarget || 30,
      });
      const created = res.data?.data as PaymentPlanDetail;
      setActivePlan(created);
      showToast(
        created.isBudgetSufficient
          ? 'Deterministic payment plan generated and saved.'
          : 'Budget shortfall detected — review lender warning.',
        created.isBudgetSufficient ? 'success' : 'error',
      );
      const listRes = await api.get('/plans');
      setSavedPlans(listRes.data?.data ?? []);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setGenerating(false);
    }
  };

  const toggleActionStatus = async (action: PlanAction) => {
    if (!activePlan) return;
    const nextStatus = action.status === 'COMPLETED' ? 'PENDING' : 'COMPLETED';
    try {
      await api.patch(`/plans/${activePlan.id}/actions/${action.id}`, {
        status: nextStatus,
      });
      setActivePlan({
        ...activePlan,
        actions: activePlan.actions.map((a) => (a.id === action.id ? { ...a, status: nextStatus } : a)),
      });
      showToast(`Marked ${action.lenderName} action as ${nextStatus.toLowerCase()}.`, 'success');
    } catch (err) {
      showToast(extractApiError(err), 'error');
    }
  };

  const requestExplanation = async () => {
    if (!activePlan) return;
    setExplaining(true);
    try {
      const res = await api.post('/ai/explain', {
        type: 'PAYMENT_PLAN',
        language: user?.preferredLanguage || 'en',
        planId: activePlan.id,
      });
      setAiExplanation(res.data?.data?.text ?? null);
    } catch (err) {
      showToast(extractApiError(err), 'error');
    } finally {
      setExplaining(false);
    }
  };

  if (loading) return <LoadingScreen />;

  const chartData = activePlan && activePlan.currentCardUtilisationPct !== null
    ? [
        {
          label: 'Overall Card Utilisation',
          Before: activePlan.currentCardUtilisationPct,
          ProjectedAfter: activePlan.projectedCardUtilisationPct ?? activePlan.currentCardUtilisationPct,
        },
      ]
    : [];

  return (
    <div className="stack-lg">
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Smart Budget-Based Payment Planner</h1>
          <p className="page-subtitle">
            Deterministic 5-step allocation: Mandatory EMIs & min dues → Budget check → Overdue → Highest utilisation → Highest APR.
          </p>
        </div>
        {savedPlans.length > 0 && (
          <SelectDropdown
            ariaLabel="Select saved payment plan"
            width={320}
            value={activePlan?.id || ''}
            onChange={(val) => void loadPlans(val)}
            options={savedPlans.map((p) => ({
              value: p.id,
              label: p.name,
              description: `Monthly budget: ${formatInr(p.monthlyBudget)}`,
            }))}
          />
        )}
      </div>

      {error && <AlertBanner tone="danger">{error}</AlertBanner>}

      <Card title="Scenario Builder" subtitle="Test different monthly budgets — all math is deterministic in exact INR paise">
        <form onSubmit={handleGenerate} className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', alignItems: 'end' }}>
          <div className="field-group">
            <label className="field-label" htmlFor="plan-name">Scenario Name</label>
            <input id="plan-name" className="input" value={planName} onChange={(e) => setPlanName(e.target.value)} />
          </div>
          <div className="field-group">
            <label className="field-label" htmlFor="plan-budget">Monthly Repayment Budget (₹)</label>
            <input id="plan-budget" type="number" min={100} className="input num" value={budget} onChange={(e) => setBudget(e.target.value)} />
          </div>
          <div className="field-group">
            <label className="field-label" htmlFor="plan-target">Target Card Utilisation (%)</label>
            <input id="plan-target" type="number" min={5} max={80} className="input num" value={targetUtil} onChange={(e) => setTargetUtil(e.target.value)} />
            <span className="field-hint">General guideline, not an official CIBIL rule.</span>
          </div>
          <div>
            <Button type="submit" disabled={generating} style={{ width: '100%' }}>
              <WalletCards size={16} /> {generating ? 'Calculating…' : 'Generate Plan'}
            </Button>
          </div>
        </form>
      </Card>

      {activePlan && (
        <>
          {!activePlan.isBudgetSufficient && (
            <AlertBanner tone="danger" title={`Financial Shortfall: ${formatInr(activePlan.shortfallAmount)}`}>
              Your budget of {formatInr(activePlan.monthlyBudget)} does not cover mandatory EMIs and minimum dues ({formatInr(activePlan.mandatoryTotal)}). Normal surplus allocation was stopped. Contact the relevant lender(s) immediately to explore repayment options.
            </AlertBanner>
          )}

          {activePlan.warnings?.length > 0 && activePlan.isBudgetSufficient && (
            <AlertBanner tone="warning" title="Planner Notices">
              <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                {activePlan.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </AlertBanner>
          )}

          <div className="grid-4">
            <StatCard label="Mandatory Reserved" value={formatInr(activePlan.mandatoryTotal)} meta="EMIs + minimum dues" />
            <StatCard label="Surplus Available" value={formatInr(activePlan.surplusAfterMandatory)} meta="After mandatory obligations" />
            <StatCard
              label="Projected Card Utilisation"
              value={formatPct(activePlan.projectedCardUtilisationPct)}
              meta={`From ${formatPct(activePlan.currentCardUtilisationPct)}`}
            />
            <StatCard label="Projected Total Balance" value={formatInr(activePlan.projectedTotalOutstanding)} meta={`Planned: ${formatInr(activePlan.totalPlannedPayment)}`} />
          </div>

          <div className="grid-2">
            <Card title="Before vs Projected Utilisation" subtitle="Effect of completing this monthly plan (if no new spending occurs)">
              {chartData.length > 0 ? (
                <div style={{ width: '100%', height: 220 }}>
                  <ResponsiveContainer>
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                      <XAxis dataKey="label" tick={{ fill: 'var(--chart-tick)', fontSize: 12 }} stroke="var(--chart-grid)" />
                      <YAxis unit="%" domain={[0, 100]} tick={{ fill: 'var(--chart-tick)', fontSize: 12 }} stroke="var(--chart-grid)" />
                      <Tooltip
                        formatter={(val: number) => `${val.toFixed(2)}%`}
                        contentStyle={{
                          background: 'var(--chart-tooltip-bg)',
                          border: '1px solid var(--chart-tooltip-border)',
                          borderRadius: 10,
                          color: 'var(--color-text-primary)',
                        }}
                        itemStyle={{ color: 'var(--color-text-primary)' }}
                        labelStyle={{ color: 'var(--color-text-secondary)' }}
                      />
                      <Legend wrapperStyle={{ color: 'var(--color-text-secondary)', fontSize: 12 }} />
                      <Bar dataKey="Before" name="Current Utilisation" fill="var(--chart-bar-bg)" radius={[6, 6, 0, 0]} maxBarSize={68} />
                      <Bar dataKey="ProjectedAfter" name="Projected After Plan" fill="var(--color-teal-500)" radius={[6, 6, 0, 0]} maxBarSize={68} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>No credit card limits available to chart.</p>
              )}
            </Card>

            <Card
              title="Plain-Language Explanation"
              subtitle="ScoreSaathi AI explains the deterministic plan without changing amounts"
              action={
                <Button variant="teal" size="sm" onClick={requestExplanation} disabled={explaining}>
                  <Sparkles size={14} /> {explaining ? 'Explaining…' : 'Explain with AI'}
                </Button>
              }
            >
              {aiExplanation ? (
                <MarkdownRenderer content={aiExplanation} />
              ) : (
                <p style={{ fontSize: 13, color: 'var(--color-text-secondary)', lineHeight: 1.6 }}>
                  Click <strong>Explain with AI</strong> for a clear walkthrough in your preferred language explaining why each payment was prioritised in this sequence.
                </p>
              )}
            </Card>
          </div>

          <Card
            title="Prioritised Payment Schedule"
            subtitle="Mark actions complete as you pay your lenders"
            action={
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Link to="/payday-split">
                  <Button variant="secondary" size="sm">
                    <CalendarCheck2 size={14} /> Payday Checklist
                  </Button>
                </Link>
                <CalendarSyncButton
                  size="sm"
                  label="Add to Phone Calendar"
                  onClick={() => setShowCalendarExport(true)}
                />
              </div>
            }
          >
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Account</th>
                    <th>Category</th>
                    <th>Priority</th>
                    <th>Amount</th>
                    <th>Suggested Date</th>
                    <th>Due Date</th>
                    <th>Balance After</th>
                    <th>Util After</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {activePlan.actions.map((act) => (
                    <tr key={act.id}>
                      <td className="num">{act.sequenceOrder}</td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{act.lenderName}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--color-text-muted)' }}>{act.maskedAccountNumber}</div>
                      </td>
                      <td>{humanizeEnum(act.stepCategory)}</td>
                      <td><Badge tone={getPriorityTone(act.priority)}>{act.priority}</Badge></td>
                      <td className="num" style={{ fontWeight: 700 }}>{formatInr(act.recommendedAmount)}</td>
                      <td className="num">{formatDate(act.suggestedPaymentDate)}</td>
                      <td className="num">{formatDate(act.dueDate)}</td>
                      <td className="num">{formatInr(act.remainingBalanceAfter)}</td>
                      <td className="num">{formatPct(act.expectedUtilisationAfterPct)}</td>
                      <td>
                        <Button
                          variant={act.status === 'COMPLETED' ? 'teal' : 'secondary'}
                          size="sm"
                          onClick={() => void toggleActionStatus(act)}
                        >
                          <CheckCircle2 size={14} /> {act.status === 'COMPLETED' ? 'Paid' : 'Mark Paid'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p style={{ fontSize: 11.5, color: 'var(--color-text-muted)', marginTop: 14 }}>
              {MANDATORY_DISCLAIMERS.PLANNER}
            </p>
          </Card>
        </>
      )}
      <CalendarExportModal
        open={showCalendarExport}
        onClose={() => setShowCalendarExport(false)}
        plan={
          activePlan
            ? {
                id: activePlan.id,
                name: activePlan.name,
                planningStartDate: activePlan.planningStartDate,
                actions: activePlan.actions,
                reportingReferenceDates:
                  activePlan.reportingReferenceDates ??
                  activePlan.snapshot?.reportingReferenceDates ??
                  [],
              }
            : null
        }
      />
    </div>
  );
};
