import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  CheckCircle2,
  CreditCard,
  Info,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Split,
} from 'lucide-react';
import {
  computePortfolioSafeToSpend,
  evaluatePurchase,
  type AdvisorCardInput,
  type PurchaseVerdict,
  type SafeToSpendStatus,
} from '@scoresaathi/shared';
import { AlertBanner, Badge, Button, Card, EmptyState, LoadingScreen, StatCard } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api, extractApiError } from '../services/api';
import { formatDate, formatInr, formatPct } from '../utils/format';

const QUICK_AMOUNTS = [1000, 2500, 5000, 10000, 25000, 50000];

function verdictMeta(verdict: PurchaseVerdict): {
  label: string;
  tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral';
} {
  switch (verdict) {
    case 'BEST_CHOICE':
      return { label: 'Best Choice', tone: 'success' };
    case 'GOOD_OPTION':
      return { label: 'Good Option', tone: 'info' };
    case 'CAUTION_ABOVE_TARGET':
      return { label: 'Above Target', tone: 'warning' };
    case 'AVOID_OVERDUE':
      return { label: 'Avoid — Overdue', tone: 'danger' };
    case 'OVER_LIMIT':
      return { label: 'Over Limit', tone: 'danger' };
    case 'NEEDS_LIMIT':
      return { label: 'Limit Missing', tone: 'warning' };
    default:
      return { label: 'Unavailable', tone: 'neutral' };
  }
}

function safeStatusTone(status: SafeToSpendStatus): 'success' | 'warning' | 'danger' | 'neutral' {
  switch (status) {
    case 'SAFE':
      return 'success';
    case 'AT_TARGET':
    case 'OVER_TARGET':
    case 'MISSING_LIMIT':
      return 'warning';
    case 'PAUSE_OVERDUE':
    case 'OVER_LIMIT':
      return 'danger';
    default:
      return 'neutral';
  }
}

function safeStatusLabel(status: SafeToSpendStatus): string {
  switch (status) {
    case 'SAFE':
      return 'Safe Headroom';
    case 'AT_TARGET':
      return 'At Target';
    case 'OVER_TARGET':
      return 'Over Target';
    case 'OVER_LIMIT':
      return 'Over Limit';
    case 'PAUSE_OVERDUE':
      return 'Paused (Overdue)';
    case 'MISSING_LIMIT':
      return 'Add Limit';
    default:
      return 'Inactive';
  }
}

/** Dual-segment utilisation bar with a crisp target guideline tick marker */
const TargetUtilisationBar: React.FC<{
  currentPct: number;
  projectedPct?: number;
  targetPct: number;
}> = ({ currentPct, projectedPct, targetPct }) => {
  const curClamped = Math.max(0, Math.min(100, currentPct));
  const projClamped = projectedPct !== undefined ? Math.max(curClamped, Math.min(100, projectedPct)) : curClamped;
  const tickPos = Math.max(2, Math.min(98, targetPct));

  const projColor =
    projClamped <= targetPct
      ? 'var(--color-teal-500)'
      : projClamped <= 50
        ? 'var(--color-warning-main)'
        : 'var(--color-danger-main)';

  return (
    <div
      style={{
        position: 'relative',
        height: 10,
        borderRadius: 999,
        background: 'var(--color-bg-muted)',
        overflow: 'visible',
      }}
      aria-label={`Current ${currentPct.toFixed(1)}%${projectedPct !== undefined ? `, projected ${projectedPct.toFixed(1)}%` : ''}, target ${targetPct}%`}
    >
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          borderRadius: 999,
          overflow: 'hidden',
        }}
      >
        {/* Projected addition highlight */}
        {projClamped > curClamped && (
          <div
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              bottom: 0,
              width: `${projClamped}%`,
              background: projColor,
              opacity: 0.45,
              transition: 'width 0.25s ease',
            }}
          />
        )}
        {/* Current balance bar */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            bottom: 0,
            width: `${curClamped}%`,
            background:
              curClamped <= targetPct
                ? 'var(--color-teal-500)'
                : curClamped <= 50
                  ? 'var(--color-warning-main)'
                  : 'var(--color-danger-main)',
            transition: 'width 0.25s ease',
          }}
        />
      </div>
      {/* Target guideline marker tick */}
      <div
        title={`${targetPct}% target guideline`}
        style={{
          position: 'absolute',
          left: `${tickPos}%`,
          top: -3,
          bottom: -3,
          width: 2,
          borderRadius: 1,
          background: 'var(--color-text-primary)',
          opacity: 0.72,
        }}
      />
    </div>
  );
};

export const CardPickerPage: React.FC = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reportDate, setReportDate] = useState<string | null>(null);
  const [isSynthetic, setIsSynthetic] = useState(false);
  const [baseCards, setBaseCards] = useState<AdvisorCardInput[]>([]);

  const [purchaseInput, setPurchaseInput] = useState<string>('10000');
  const [targetPctInput, setTargetPctInput] = useState<string>(String(user?.targetUtilisationPct ?? 30));
  const [showAdjust, setShowAdjust] = useState(false);
  // Optional temporary live balance overrides (e.g. unbilled spends since report date)
  const [balanceOverrides, setBalanceOverrides] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        setLoading(true);
        const res = await api.get('/accounts/card-advisor');
        const d = res.data?.data;
        if (!active || !d) return;
        setReportDate(d.reportDate ?? null);
        setIsSynthetic(Boolean(d.isSynthetic));
        const cards: AdvisorCardInput[] = (d.portfolio?.cards ?? []).map(
          (c: {
            accountId: string;
            lenderName: string;
            maskedAccountNumber: string;
            accountStatus: AdvisorCardInput['accountStatus'];
            currentBalance: number;
            creditLimit: number | null;
            overdueAmount: number;
            daysPastDue: number;
            interestRateApr: number | null;
            dueDayOfMonth: number | null;
          }) => ({
            id: c.accountId,
            lenderName: c.lenderName,
            maskedAccountNumber: c.maskedAccountNumber,
            accountType: 'CREDIT_CARD' as const,
            accountStatus: c.accountStatus,
            currentBalance: c.currentBalance,
            creditLimit: c.creditLimit,
            overdueAmount: c.overdueAmount,
            daysPastDue: c.daysPastDue,
            interestRateApr: c.interestRateApr,
            dueDayOfMonth: c.dueDayOfMonth,
          }),
        );
        setBaseCards(cards);
        if (d.portfolio?.targetUtilisationPct) {
          setTargetPctInput(String(d.portfolio.targetUtilisationPct));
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

  const effectiveCards = useMemo<AdvisorCardInput[]>(() => {
    return baseCards.map((c) => {
      const ov = balanceOverrides[c.id];
      if (ov !== undefined && ov.trim() !== '') {
        const parsed = Number(ov);
        if (Number.isFinite(parsed) && parsed >= 0) {
          return { ...c, currentBalance: parsed };
        }
      }
      return c;
    });
  }, [baseCards, balanceOverrides]);

  const numericTarget = useMemo(() => {
    const n = Number(targetPctInput);
    return Number.isFinite(n) && n >= 5 && n <= 80 ? n : 30;
  }, [targetPctInput]);

  const numericAmount = useMemo(() => {
    const cleaned = purchaseInput.replace(/[₹,\s]/g, '');
    const n = Number(cleaned);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, [purchaseInput]);

  const portfolio = useMemo(
    () => computePortfolioSafeToSpend(effectiveCards, numericTarget),
    [effectiveCards, numericTarget],
  );

  const result = useMemo(
    () => evaluatePurchase(effectiveCards, numericAmount, numericTarget),
    [effectiveCards, numericAmount, numericTarget],
  );

  const hasOverrides = Object.values(balanceOverrides).some((v) => v.trim() !== '');

  if (loading) return <LoadingScreen label="Loading Safe-to-Spend & Card Picker…" />;

  if (error) {
    return <AlertBanner tone="danger" title="Could not load card advisor">{error}</AlertBanner>;
  }

  if (baseCards.length === 0) {
    return (
      <div>
        <div className="page-header">
          <div>
            <h1 className="page-title">Card Picker & Safe-to-Spend</h1>
            <p className="page-subtitle">Check which card keeps your utilisation safest before every purchase.</p>
          </div>
        </div>
        <Card>
          <EmptyState
            icon={<CreditCard size={24} />}
            title="No credit cards found yet"
            description="Upload and confirm a credit report containing at least one credit card to unlock Safe-to-Spend limits and pre-purchase guidance."
            action={
              <Link to="/reports/upload">
                <Button>Upload credit report</Button>
              </Link>
            }
          />
        </Card>
      </div>
    );
  }

  const verdictBannerTone =
    result.recommendationType === 'USE_CARD'
      ? 'success'
      : result.recommendationType === 'SPLIT_CARD_AND_UPI'
        ? 'info'
        : result.recommendationType === 'INVALID_AMOUNT'
          ? 'info'
          : 'warning';

  const VerdictIcon =
    result.recommendationType === 'USE_CARD'
      ? CheckCircle2
      : result.recommendationType === 'SPLIT_CARD_AND_UPI'
        ? Split
        : result.recommendationType === 'USE_UPI_DEBIT' || result.recommendationType === 'CAUTION_CARD_OR_UPI'
          ? Smartphone
          : Info;

  return (
    <div className="stack-lg">
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Should I Swipe This?</h1>
          <p className="page-subtitle">
            Instant deterministic card picker & rupee Safe-to-Spend limits — no mental math required.
            {reportDate ? ` Baseline report: ${formatDate(reportDate)}.` : ''}
          </p>
        </div>
        {isSynthetic && <Badge tone="warning">Synthetic Demo Data</Badge>}
      </div>

      {/* Top Safe-to-Spend Summary */}
      <div className="grid-4">
        <StatCard
          label="Total Safe-to-Spend"
          value={formatInr(portfolio.totalSafeToSpendInr)}
          meta={`Before hitting ${numericTarget}% per usable card`}
          icon={<ShieldCheck size={16} />}
          badge={
            <Badge tone={portfolio.totalSafeToSpendInr > 0 ? 'success' : 'warning'}>
              {portfolio.totalSafeToSpendInr > 0 ? 'Available' : 'Paused'}
            </Badge>
          }
        />
        <StatCard
          label="Combined Utilisation"
          value={formatPct(portfolio.overallUtilisationPct)}
          meta={`${formatInr(portfolio.totalCardBalance)} of ${formatInr(portfolio.totalCreditLimit)}`}
          icon={<CreditCard size={16} />}
        />
        <StatCard
          label="Usable Cards Tracked"
          value={String(portfolio.usableCardCount)}
          meta={portfolio.missingLimitCount > 0 ? `${portfolio.missingLimitCount} missing limit` : 'All limits recorded'}
        />
        <StatCard
          label="Cards Paused (Overdue)"
          value={String(portfolio.overdueCardCount)}
          meta={portfolio.overdueCardCount > 0 ? 'Never spend until cleared' : 'No overdue cards'}
          icon={portfolio.overdueCardCount > 0 ? <AlertTriangle size={16} /> : undefined}
        />
      </div>

      {/* Feature #1: Pre-Purchase Input & Live Answer */}
      <Card
        title="Pre-Purchase Card Checker"
        subtitle="Enter a planned expense in ₹ to compare every credit card instantly"
        action={
          <Button variant="ghost" size="sm" onClick={() => setShowAdjust((s) => !s)}>
            {showAdjust ? 'Hide balance adjust' : 'Adjust live balances'}
          </Button>
        }
      >
        <div className="stack-md">
          <div className="form-grid" style={{ alignItems: 'end' }}>
            <div className="field-group">
              <label className="field-label" htmlFor="purchase-amount">How much are you planning to spend? (₹)</label>
              <input
                id="purchase-amount"
                type="number"
                min={0}
                step="1"
                inputMode="numeric"
                className="input num"
                style={{ fontSize: 20, fontWeight: 700, padding: '12px 14px' }}
                placeholder="e.g. 10000"
                value={purchaseInput}
                onChange={(e) => setPurchaseInput(e.target.value)}
              />
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="advisor-target">Target Guideline (%)</label>
              <input
                id="advisor-target"
                type="number"
                min={5}
                max={80}
                className="input num"
                style={{ fontSize: 16, fontWeight: 600, padding: '12px 14px' }}
                value={targetPctInput}
                onChange={(e) => setTargetPctInput(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: 12, color: 'var(--color-text-muted)', marginRight: 4 }}>Quick amounts:</span>
            {QUICK_AMOUNTS.map((amt) => {
              const active = numericAmount === amt;
              return (
                <Button
                  key={amt}
                  type="button"
                  size="sm"
                  variant={active ? 'primary' : 'secondary'}
                  onClick={() => setPurchaseInput(String(amt))}
                >
                  {formatInr(amt)}
                </Button>
              );
            })}
          </div>

          {/* Optional temporary unbilled-spend adjustment */}
          {showAdjust && (
            <div
              style={{
                padding: 16,
                borderRadius: 12,
                background: 'var(--color-bg-app)',
                border: '1px solid var(--color-border)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 10, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>Temporary Live Balance Check</div>
                  <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                    Include any unbilled spends or recent payments made since your report date (does not alter saved reports).
                  </div>
                </div>
                {hasOverrides && (
                  <Button variant="ghost" size="sm" onClick={() => setBalanceOverrides({})}>
                    <RotateCcw size={13} /> Reset to report
                  </Button>
                )}
              </div>
              <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
                {baseCards.map((c) => (
                  <div key={c.id} className="field-group">
                    <label className="field-label">{c.lenderName} ({c.maskedAccountNumber})</label>
                    <input
                      type="number"
                      min={0}
                      className="input num"
                      placeholder={String(c.currentBalance)}
                      value={balanceOverrides[c.id] ?? ''}
                      onChange={(e) => setBalanceOverrides((prev) => ({ ...prev, [c.id]: e.target.value }))}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Crystal-Clear Recommendation Banner */}
          <div
            style={{
              padding: '18px 20px',
              borderRadius: 14,
              border: '1px solid',
              borderColor:
                verdictBannerTone === 'success'
                  ? 'var(--color-success-border)'
                  : verdictBannerTone === 'warning'
                    ? 'var(--color-warning-border)'
                    : 'var(--color-info-border)',
              background:
                verdictBannerTone === 'success'
                  ? 'var(--color-success-bg)'
                  : verdictBannerTone === 'warning'
                    ? 'var(--color-warning-bg)'
                    : 'var(--color-info-bg)',
              display: 'flex',
              gap: 14,
              alignItems: 'flex-start',
            }}
          >
            <VerdictIcon
              size={24}
              style={{
                flexShrink: 0,
                marginTop: 2,
                color:
                  verdictBannerTone === 'success'
                    ? 'var(--color-success-text)'
                    : verdictBannerTone === 'warning'
                      ? 'var(--color-warning-title)'
                      : 'var(--color-info-text)',
              }}
            />
            <div style={{ flex: 1 }}>
              <div
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 18,
                  fontWeight: 800,
                  color:
                    verdictBannerTone === 'success'
                      ? 'var(--color-success-text)'
                      : verdictBannerTone === 'warning'
                        ? 'var(--color-warning-title)'
                        : 'var(--color-info-text)',
                }}
              >
                {result.headline}
              </div>
              <p style={{ marginTop: 4, fontSize: 13.5, color: 'var(--color-text-primary)', lineHeight: 1.5 }}>
                {result.summary}
              </p>

              {result.portfolioWarning && (
                <p style={{ marginTop: 8, fontSize: 12.5, color: 'var(--color-warning-text)', fontWeight: 500 }}>
                  ⚠ {result.portfolioWarning}
                </p>
              )}

              {result.portfolioCurrentUtilisationPct !== null &&
                result.portfolioProjectedUtilisationPct !== null &&
                numericAmount > 0 && (
                  <div style={{ marginTop: 12, maxWidth: 440 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 6, color: 'var(--color-text-secondary)' }}>
                      <span>Combined Portfolio Utilisation</span>
                      <span className="num" style={{ fontWeight: 700, color: 'var(--color-text-primary)' }}>
                        {formatPct(result.portfolioCurrentUtilisationPct)} → {formatPct(result.portfolioProjectedUtilisationPct)}
                      </span>
                    </div>
                    <TargetUtilisationBar
                      currentPct={result.portfolioCurrentUtilisationPct}
                      projectedPct={result.portfolioProjectedUtilisationPct}
                      targetPct={numericTarget}
                    />
                  </div>
                )}
            </div>
          </div>

          {/* Card-by-card comparison when amount > 0 */}
          {result.evaluations.length > 0 && (
            <div className="stack-sm">
              <div style={{ fontSize: 12.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--color-text-muted)', marginTop: 4 }}>
                All Cards Compared for {formatInr(result.purchaseAmountInr)}
              </div>
              {result.evaluations.map((ev) => {
                const meta = verdictMeta(ev.verdict);
                const isWinner = ev.verdict === 'BEST_CHOICE';
                return (
                  <div
                    key={ev.accountId}
                    style={{
                      padding: '14px 16px',
                      borderRadius: 12,
                      border: `1px solid ${isWinner ? 'var(--color-teal-border)' : 'var(--color-border)'}`,
                      background: isWinner ? 'var(--color-teal-50)' : 'var(--color-bg-app)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {ev.verdict === 'AVOID_OVERDUE' || ev.verdict === 'OVER_LIMIT' ? (
                          <Ban size={16} color="var(--color-danger-main)" />
                        ) : (
                          <CreditCard size={16} color={isWinner ? 'var(--color-teal-700)' : 'var(--color-link)'} />
                        )}
                        <strong style={{ fontSize: 14.5 }}>{ev.lenderName}</strong>
                        <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{ev.maskedAccountNumber}</span>
                        {ev.interestRateApr !== null && (
                          <span style={{ fontSize: 11.5, color: 'var(--color-text-muted)' }}>• {ev.interestRateApr}% APR</span>
                        )}
                      </div>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </div>

                    {ev.currentUtilisationPct !== null && ev.projectedUtilisationPct !== null && (
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 6 }}>
                          <span style={{ color: 'var(--color-text-secondary)' }}>
                            Balance: <strong className="num">{formatInr(ev.currentBalance)}</strong> → <strong className="num">{formatInr(ev.projectedBalance)}</strong>
                            {ev.creditLimit ? ` (limit ${formatInr(ev.creditLimit)})` : ''}
                          </span>
                          <span className="num" style={{ fontWeight: 700 }}>
                            {formatPct(ev.currentUtilisationPct)} → {formatPct(ev.projectedUtilisationPct)}
                          </span>
                        </div>
                        <TargetUtilisationBar
                          currentPct={ev.currentUtilisationPct}
                          projectedPct={ev.projectedUtilisationPct}
                          targetPct={numericTarget}
                        />
                      </div>
                    )}

                    <div style={{ fontSize: 12.5, color: 'var(--color-text-secondary)' }}>
                      {ev.reason}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <p style={{ fontSize: 11.5, color: 'var(--color-text-muted)' }}>
            {result.disclaimer}
          </p>
        </div>
      </Card>

      {/* Feature #2: Safe-to-Spend Rupee Headroom per Card */}
      <Card
        title="Safe-to-Spend Limit by Card"
        subtitle={`Simple rupee headroom before each card crosses your ${numericTarget}% target line (vertical tick)`}
        action={
          <Link to="/accounts" style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-link)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            Edit limits <ArrowRight size={14} />
          </Link>
        }
      >
        <div className="grid-2">
          {portfolio.cards.map((c) => (
            <div
              key={c.accountId}
              style={{
                padding: 16,
                borderRadius: 14,
                border: '1px solid var(--color-border)',
                background: 'var(--color-bg-app)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{c.lenderName}</div>
                  <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{c.maskedAccountNumber}</div>
                </div>
                <Badge tone={safeStatusTone(c.status)}>{safeStatusLabel(c.status)}</Badge>
              </div>

              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <div style={{ fontSize: 11.5, color: 'var(--color-text-muted)' }}>
                    {c.status === 'OVER_TARGET' || c.status === 'OVER_LIMIT'
                      ? `Above ${numericTarget}% Target By`
                      : 'Safe to Spend'}
                  </div>
                  <div
                    className="num"
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontSize: 26,
                      fontWeight: 800,
                      color:
                        c.status === 'SAFE'
                          ? 'var(--color-teal-700)'
                          : c.status === 'PAUSE_OVERDUE' || c.status === 'OVER_LIMIT'
                            ? 'var(--color-danger-main)'
                            : 'var(--color-warning-title)',
                    }}
                  >
                    {c.status === 'OVER_TARGET' || c.status === 'OVER_LIMIT'
                      ? formatInr(c.amountOverTargetInr)
                      : c.safeToSpendInr !== null
                        ? formatInr(c.safeToSpendInr)
                        : '—'}
                  </div>
                </div>
                {c.targetBalanceInr !== null && (
                  <div style={{ textAlign: 'right', fontSize: 12, color: 'var(--color-text-secondary)' }}>
                    <div>Current: <strong className="num">{formatInr(c.currentBalance)}</strong></div>
                    <div>{numericTarget}% cap: <strong className="num">{formatInr(c.targetBalanceInr)}</strong></div>
                  </div>
                )}
              </div>

              {c.currentUtilisationPct !== null && (
                <div>
                  <TargetUtilisationBar currentPct={c.currentUtilisationPct} targetPct={numericTarget} />
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--color-text-muted)', marginTop: 5 }}>
                    <span className="num">{formatPct(c.currentUtilisationPct)} used</span>
                    <span>Target tick: {numericTarget}%</span>
                  </div>
                </div>
              )}

              <div style={{ fontSize: 12.5, color: 'var(--color-text-secondary)' }}>{c.note}</div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};
