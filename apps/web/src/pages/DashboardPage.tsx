import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  CreditCard,
  GitCompareArrows,
  IndianRupee,
  ShieldCheck,
  UploadCloud,
  WalletCards,
} from 'lucide-react';
import {
  computePortfolioSafeToSpend,
  MANDATORY_DISCLAIMERS,
  type AccountStatus,
  type AccountType,
  type CreditAnalysisSummary,
} from '@scoresaathi/shared';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  EmptyState,
  LoadingScreen,
  ProgressBar,
  ScoreGauge,
  StatCard,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api, extractApiError } from '../services/api';
import { formatDate, formatInr, formatPct, getPriorityTone, getScoreCategory } from '../utils/format';

interface ReportListItem {
  id: string;
  bureauName: string;
  reportDate: string | null;
  reportedScore: number | null;
  isSynthetic: boolean;
  status: string;
  accountCount: number;
}

interface AccountItem {
  id: string;
  lenderName: string;
  maskedAccountNumber: string;
  accountType: string;
  currentBalance: number;
  creditLimit: number | null;
  overdueAmount: number;
  minimumDue: number | null;
  emiAmount: number | null;
  interestRateApr?: number | null;
  daysPastDue?: number;
  utilisationPct: number | null;
  nextDueDate: string | null;
  accountStatus: string;
}

interface PlanSummary {
  id: string;
  name: string;
  monthlyBudget: number;
  totalActions: number;
  completedActions: number;
  isBudgetSufficient: boolean;
}

interface ComparisonSummary {
  id: string;
  previousScore: number | null;
  latestScore: number | null;
  scoreDelta: number | null;
  previousUtilPct: number | null;
  latestUtilPct: number | null;
  verifiedCount: number;
  partialCount: number;
  notReflectedCount: number;
  previousReportDate: string | null;
  latestReportDate: string | null;
}

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reports, setReports] = useState<ReportListItem[]>([]);
  const [analysis, setAnalysis] = useState<CreditAnalysisSummary | null>(null);
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [latestPlan, setLatestPlan] = useState<PlanSummary | null>(null);
  const [latestComp, setLatestComp] = useState<ComparisonSummary | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        setLoading(true);
        const [repRes, planRes, compRes] = await Promise.all([
          api.get('/reports'),
          api.get('/plans'),
          api.get('/comparisons'),
        ]);

        const repList: ReportListItem[] = repRes.data?.data ?? [];
        if (!active) return;
        setReports(repList);
        setLatestPlan(planRes.data?.data?.[0] ?? null);
        setLatestComp(compRes.data?.data?.[0] ?? null);

        const confirmed = repList.find((r) => r.status === 'CONFIRMED') ?? repList[0];
        if (confirmed) {
          const detailRes = await api.get(`/reports/${confirmed.id}`);
          if (active) {
            setAnalysis(detailRes.data?.data?.analysis ?? null);
            setAccounts(detailRes.data?.data?.accounts ?? []);
          }
        }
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

  if (loading) return <LoadingScreen label="Loading credit health dashboard…" />;

  if (error) {
    return <AlertBanner tone="danger" title="Could not load dashboard">{error}</AlertBanner>;
  }

  if (reports.length === 0 || !analysis) {
    return (
      <div>
        <div className="page-header">
          <div>
            <h1 className="page-title">Credit Health Dashboard</h1>
            <p className="page-subtitle">Upload a credit report PDF or enter accounts manually to unlock your dashboard.</p>
          </div>
        </div>
        <Card>
          <EmptyState
            icon={<UploadCloud size={24} />}
            title="No confirmed credit reports yet"
            description="Upload a text-based PDF credit report (or try our clearly labelled synthetic demonstration PDF) to inspect utilisation, overdue dues, and build a budget-aware repayment plan."
            action={
              <Link to="/reports/upload">
                <Button>
                  <UploadCloud size={16} /> Upload first report
                </Button>
              </Link>
            }
          />
        </Card>
      </div>
    );
  }

  const scoreBand = getScoreCategory(analysis.reportedScore);
  const cardChartData = accounts
    .filter((a) => a.accountType === 'CREDIT_CARD' && a.accountStatus !== 'CLOSED')
    .map((a) => ({
      name: a.lenderName,
      utilisation: a.utilisationPct ?? 0,
      balance: a.currentBalance,
    }));

  const scoreHistoryData = reports
    .filter((r) => r.reportedScore !== null && r.reportDate)
    .slice()
    .reverse()
    .map((r) => ({
      date: formatDate(r.reportDate),
      score: r.reportedScore,
    }));

  const planCompletionPct =
    latestPlan && latestPlan.totalActions > 0
      ? Math.round((latestPlan.completedActions / latestPlan.totalActions) * 100)
      : 0;

  const safeSummary = computePortfolioSafeToSpend(
    accounts.map((a) => ({
      id: a.id,
      lenderName: a.lenderName,
      maskedAccountNumber: a.maskedAccountNumber,
      accountType: a.accountType as AccountType,
      accountStatus: a.accountStatus as AccountStatus,
      currentBalance: a.currentBalance,
      creditLimit: a.creditLimit,
      overdueAmount: a.overdueAmount,
      daysPastDue: a.daysPastDue ?? 0,
      interestRateApr: a.interestRateApr ?? null,
    })),
    user?.targetUtilisationPct ?? 30,
  );

  return (
    <div className="stack-lg">
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Credit Health Dashboard</h1>
          <p className="page-subtitle">
            Based on {analysis.bureauName.replace(/_/g, ' ')} report dated {formatDate(analysis.reportDate)}.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link to="/reports/upload">
            <Button variant="secondary">
              <UploadCloud size={15} /> Upload new report
            </Button>
          </Link>
          <Link to="/planner">
            <Button>
              <WalletCards size={15} /> Open payment planner
            </Button>
          </Link>
        </div>
      </div>

      {analysis.isSynthetic && (
        <AlertBanner tone="warning" title="Synthetic Demonstration Data Active">
          {MANDATORY_DISCLAIMERS.SYNTHETIC_PDF} Upload your own report to analyse personal data.
        </AlertBanner>
      )}

      {/* Calm Safe-to-Spend & Pre-Purchase Shortcut */}
      {safeSummary.cards.length > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 14,
            padding: '15px 18px',
            borderRadius: 14,
            background: 'var(--color-bg-surface)',
            border: '1px solid var(--color-border)',
            boxShadow: 'var(--shadow-xs)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 11,
                background: safeSummary.totalSafeToSpendInr > 0 ? 'var(--color-teal-50)' : 'var(--color-warning-bg)',
                border: `1px solid ${safeSummary.totalSafeToSpendInr > 0 ? 'var(--color-teal-border)' : 'var(--color-warning-border)'}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: safeSummary.totalSafeToSpendInr > 0 ? 'var(--color-teal-700)' : 'var(--color-warning-title)',
                flexShrink: 0,
              }}
            >
              <ShieldCheck size={20} />
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--color-text-muted)', fontWeight: 600 }}>
                SAFE-TO-SPEND HEADROOM ({safeSummary.targetUtilisationPct}% TARGET)
              </div>
              <div style={{ fontSize: 15, fontWeight: 700, marginTop: 1 }}>
                <span className="num" style={{ color: safeSummary.totalSafeToSpendInr > 0 ? 'var(--color-teal-700)' : 'var(--color-warning-title)' }}>
                  {formatInr(safeSummary.totalSafeToSpendInr)}
                </span>
                <span style={{ fontSize: 13, fontWeight: 400, color: 'var(--color-text-secondary)', marginLeft: 8 }}>
                  {safeSummary.totalSafeToSpendInr > 0
                    ? `available across ${safeSummary.usableCardCount} usable card(s) without crossing target`
                    : 'All usable cards are at/above target or paused (overdue). Prefer UPI/Debit.'}
                </span>
              </div>
            </div>
          </div>
          <Link to="/card-picker">
            <Button variant="teal" size="sm">
              Should I Swipe This? <ArrowRight size={14} />
            </Button>
          </Link>
        </div>
      )}

      {/* Top Metrics */}
      <div className="grid-4">
        <StatCard
          label="Total Outstanding Credit"
          value={formatInr(analysis.totalOutstanding)}
          meta={`${analysis.activeAccountsCount} active • ${analysis.closedAccountsCount} closed`}
          icon={<IndianRupee size={16} />}
        />
        <StatCard
          label="Credit Card Utilisation"
          value={formatPct(analysis.overallUtilisationPct)}
          meta={`${formatInr(analysis.totalCardOutstanding)} of ${formatInr(analysis.totalCreditLimit)}`}
          icon={<CreditCard size={16} />}
          badge={
            analysis.overallUtilisationPct !== null ? (
              <Badge tone={analysis.overallUtilisationPct <= 30 ? 'success' : analysis.overallUtilisationPct <= 50 ? 'warning' : 'danger'}>
                {analysis.overallUtilisationPct <= 30 ? 'Within 30%' : 'Above 30%'}
              </Badge>
            ) : undefined
          }
        />
        <StatCard
          label="Overdue Accounts"
          value={String(analysis.overdueAccountsCount)}
          meta={analysis.totalOverdueAmount > 0 ? `${formatInr(analysis.totalOverdueAmount)} overdue` : 'No overdue balances'}
          icon={<AlertTriangle size={16} />}
          badge={<Badge tone={analysis.overdueAccountsCount > 0 ? 'danger' : 'success'}>{analysis.overdueAccountsCount > 0 ? 'Action Needed' : 'Clear'}</Badge>}
        />
        <StatCard
          label="Upcoming EMIs & Min Dues"
          value={formatInr(analysis.totalUpcomingEmi + analysis.totalUpcomingMinDue)}
          meta={`EMIs ${formatInr(analysis.totalUpcomingEmi)} • Min ${formatInr(analysis.totalUpcomingMinDue)}`}
          icon={<WalletCards size={16} />}
        />
      </div>

      {/* Score + Charts Row */}
      <div className="grid-3">
        <Card
          title="Reported Credit Score"
          subtitle={scoreBand.note}
          action={<Badge tone={scoreBand.tone}>{scoreBand.label}</Badge>}
        >
          <ScoreGauge
            score={analysis.reportedScore}
            reportDate={formatDate(analysis.reportDate)}
            isSynthetic={analysis.isSynthetic}
          />
          <p style={{ fontSize: 11.5, color: 'var(--color-text-muted)', marginTop: 12, lineHeight: 1.5 }}>
            {MANDATORY_DISCLAIMERS.SCORE}
          </p>
        </Card>

        <Card title="Card Utilisation Breakdown" subtitle="30% reference guideline shown for planning only">
          {cardChartData.length === 0 ? (
            <p style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>No active credit cards found.</p>
          ) : (
            <div style={{ width: '100%', height: 210 }}>
              <ResponsiveContainer>
                <BarChart data={cardChartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: 'var(--chart-tick)' }} stroke="var(--chart-grid)" />
                  <YAxis unit="%" domain={[0, 100]} tick={{ fontSize: 12, fill: 'var(--chart-tick)' }} stroke="var(--chart-grid)" />
                  <Tooltip
                    formatter={(val: number) => [`${val.toFixed(1)}%`, 'Utilisation']}
                    contentStyle={{
                      background: 'var(--chart-tooltip-bg)',
                      border: '1px solid var(--chart-tooltip-border)',
                      borderRadius: 10,
                      color: 'var(--color-text-primary)',
                    }}
                    itemStyle={{ color: 'var(--color-text-primary)' }}
                    labelStyle={{ color: 'var(--color-text-secondary)' }}
                  />
                  <Bar dataKey="utilisation" radius={[6, 6, 0, 0]} maxBarSize={54}>
                    {cardChartData.map((entry, idx) => (
                      <Cell
                        key={`cell-${idx}`}
                        fill={entry.utilisation <= 30 ? 'var(--color-teal-500)' : entry.utilisation <= 50 ? 'var(--color-warning-main)' : 'var(--color-danger-main)'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card title="Reported Score Timeline" subtitle="Historical reported snapshots">
          {scoreHistoryData.length < 2 ? (
            <div style={{ paddingTop: 24, fontSize: 13, color: 'var(--color-text-muted)', textAlign: 'center' }}>
              Upload a subsequent credit report later to plot your historical trend.
            </div>
          ) : (
            <div style={{ width: '100%', height: 210 }}>
              <ResponsiveContainer>
                <LineChart data={scoreHistoryData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11.5, fill: 'var(--chart-tick)' }} stroke="var(--chart-grid)" />
                  <YAxis domain={[300, 900]} tick={{ fontSize: 11.5, fill: 'var(--chart-tick)' }} stroke="var(--chart-grid)" />
                  <Tooltip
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
                  <Line type="monotone" dataKey="score" name="Reported Score" stroke="var(--chart-line)" strokeWidth={2.5} dot={{ r: 5 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      {/* Plan progress + Verification snapshot */}
      <div className="grid-2">
        <Card
          title="Active Payment Plan Progress"
          subtitle={latestPlan ? latestPlan.name : 'Create a budget-based plan to track monthly actions'}
          action={
            <Link to="/planner" style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-navy-700)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              Manage <ArrowRight size={14} />
            </Link>
          }
        >
          {latestPlan ? (
            <div className="stack-md">
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span>
                  Completed <strong>{latestPlan.completedActions}</strong> of <strong>{latestPlan.totalActions}</strong> actions
                </span>
                <span className="num" style={{ fontWeight: 700 }}>{planCompletionPct}%</span>
              </div>
              <ProgressBar valuePct={planCompletionPct} tone={latestPlan.isBudgetSufficient ? 'teal' : 'danger'} height={10} />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, color: 'var(--color-text-muted)' }}>
                <span>Monthly budget: <strong className="num">{formatInr(latestPlan.monthlyBudget)}</strong></span>
                <Badge tone={latestPlan.isBudgetSufficient ? 'success' : 'danger'}>
                  {latestPlan.isBudgetSufficient ? 'Budget Sufficient' : 'Shortfall Alert'}
                </Badge>
              </div>
            </div>
          ) : (
            <Link to="/planner">
              <Button variant="secondary" size="sm">Generate payment plan</Button>
            </Link>
          )}
        </Card>

        <Card
          title="Latest Report-to-Report Verification"
          subtitle={
            latestComp
              ? `${formatDate(latestComp.previousReportDate)} → ${formatDate(latestComp.latestReportDate)}`
              : 'Compare two uploaded reports to verify updates'
          }
          action={
            <Link to="/verification" style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-navy-700)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              Details <ArrowRight size={14} />
            </Link>
          }
        >
          {latestComp ? (
            <div className="stack-md">
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                <div style={{ padding: 10, borderRadius: 10, background: 'var(--color-success-bg)', textAlign: 'center' }}>
                  <div className="num" style={{ fontSize: 20, fontWeight: 800, color: 'var(--color-success-text)' }}>{latestComp.verifiedCount}</div>
                  <div style={{ fontSize: 11, color: 'var(--color-success-text)' }}>Verified</div>
                </div>
                <div style={{ padding: 10, borderRadius: 10, background: 'var(--color-warning-bg)', textAlign: 'center' }}>
                  <div className="num" style={{ fontSize: 20, fontWeight: 800, color: 'var(--color-warning-text)' }}>{latestComp.partialCount}</div>
                  <div style={{ fontSize: 11, color: 'var(--color-warning-text)' }}>Partial</div>
                </div>
                <div style={{ padding: 10, borderRadius: 10, background: 'var(--color-danger-bg)', textAlign: 'center' }}>
                  <div className="num" style={{ fontSize: 20, fontWeight: 800, color: 'var(--color-danger-text)' }}>{latestComp.notReflectedCount}</div>
                  <div style={{ fontSize: 11, color: 'var(--color-danger-text)' }}>Not Reflected</div>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, color: 'var(--color-text-secondary)' }}>
                <span>Card utilisation: <strong className="num">{formatPct(latestComp.previousUtilPct)} → {formatPct(latestComp.latestUtilPct)}</strong></span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <GitCompareArrows size={14} /> {latestComp.scoreDelta !== null ? `${latestComp.scoreDelta >= 0 ? '+' : ''}${latestComp.scoreDelta} pts observed` : 'No score delta'}
                </span>
              </div>
            </div>
          ) : (
            <Link to="/verification">
              <Button variant="secondary" size="sm">Run comparison</Button>
            </Link>
          )}
        </Card>
      </div>

      {/* Key Observations */}
      <Card
        title="Deterministic Credit Health Observations"
        subtitle="Transparent rule-based findings from your confirmed report"
        action={
          <Link to="/reports/review" style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-navy-700)' }}>
            View full analysis
          </Link>
        }
      >
        {analysis.observations.length === 0 ? (
          <p style={{ color: 'var(--color-text-secondary)', fontSize: 13.5 }}>No critical risks flagged by the rule engine.</p>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Priority</th>
                  <th>Observation</th>
                  <th>Account</th>
                  <th>Actual Value</th>
                  <th>Recommended Next Action</th>
                </tr>
              </thead>
              <tbody>
                {analysis.observations.slice(0, 5).map((obs) => (
                  <tr key={obs.id}>
                    <td><Badge tone={getPriorityTone(obs.priority)}>{obs.priority}</Badge></td>
                    <td style={{ fontWeight: 600 }}>{obs.title}</td>
                    <td style={{ color: 'var(--color-text-secondary)' }}>{obs.accountLabel ?? 'Portfolio'}</td>
                    <td className="num">{obs.actualValue}</td>
                    <td style={{ color: 'var(--color-text-secondary)', maxWidth: 320 }}>{obs.recommendedAction}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};
