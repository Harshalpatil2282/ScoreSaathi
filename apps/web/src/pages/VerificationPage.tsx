import React, { useEffect, useState } from 'react';
import { GitCompareArrows } from 'lucide-react';
import { MANDATORY_DISCLAIMERS } from '@scoresaathi/shared';
import { AlertBanner, Badge, Button, Card, LoadingScreen, StatCard } from '../components/ui';
import { SelectDropdown } from '../components/SelectDropdown';
import { useToast } from '../context/ToastContext';
import { api, extractApiError } from '../services/api';
import { formatDate, formatInr, formatPct, getVerificationTone, humanizeEnum } from '../utils/format';

interface ReportOpt {
  id: string;
  originalFilename: string;
  reportDate: string | null;
  reportedScore: number | null;
  isSynthetic: boolean;
  status: string;
}

interface ComparisonDetail {
  id: string;
  previousReportDate: string | null;
  latestReportDate: string | null;
  isSynthetic: boolean;
  previousScore: number | null;
  latestScore: number | null;
  scoreDelta: number | null;
  previousTotalBal: number;
  latestTotalBal: number;
  previousUtilPct: number | null;
  latestUtilPct: number | null;
  verifiedCount: number;
  partialCount: number;
  notReflectedCount: number;
  manualReviewCount: number;
  summaryText: string;
  changes: Array<{
    id: string;
    accountLabel: string;
    fieldName: string;
    matchConfidence: string;
    previousValue: string | null;
    latestValue: string | null;
    expectedValue: string | null;
    observedDelta: string | null;
    verificationStatus: string;
    explanation: string;
  }>;
}

export const VerificationPage: React.FC = () => {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [comparing, setComparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reports, setReports] = useState<ReportOpt[]>([]);
  const [comparisons, setComparisons] = useState<ComparisonDetail[]>([]);
  const [active, setActive] = useState<ComparisonDetail | null>(null);
  const [prevId, setPrevId] = useState('');
  const [latestId, setLatestId] = useState('');

  const loadAll = async (selectCompId?: string) => {
    try {
      setLoading(true);
      const [repRes, compRes] = await Promise.all([api.get('/reports'), api.get('/comparisons')]);
      const rList: ReportOpt[] = repRes.data?.data ?? [];
      setReports(rList);
      if (rList.length >= 2) {
        setLatestId((cur) => cur || rList[0].id);
        setPrevId((cur) => cur || rList[1].id);
      }

      const cList = compRes.data?.data ?? [];
      setComparisons(cList);
      const targetCompId = selectCompId || cList[0]?.id;
      if (targetCompId) {
        const detailRes = await api.get(`/comparisons/${targetCompId}`);
        setActive(detailRes.data?.data ?? null);
      }
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const runComparison = async () => {
    if (!prevId || !latestId || prevId === latestId) {
      setError('Select two different credit reports to compare.');
      return;
    }
    setError(null);
    setComparing(true);
    try {
      const res = await api.post('/reports/compare', {
        previousReportId: prevId,
        latestReportId: latestId,
      });
      const created = res.data?.data as ComparisonDetail;
      setActive(created);
      showToast('Report comparison completed and saved.', 'success');
      const compRes = await api.get('/comparisons');
      setComparisons(compRes.data?.data ?? []);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setComparing(false);
    }
  };

  if (loading) return <LoadingScreen />;

  return (
    <div className="stack-lg">
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Progress & Report Verification</h1>
          <p className="page-subtitle">
            Compare your previous credit report with a newly uploaded report to verify which planned changes are reflected.
          </p>
        </div>
      </div>

      {error && <AlertBanner tone="danger">{error}</AlertBanner>}

      <Card title="Compare Two Reports" subtitle="Accounts are matched strictly by lender, account type, and masked account tail">
        <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', alignItems: 'end' }}>
          <div className="field-group">
            <label className="field-label">Previous (Baseline) Report</label>
            <SelectDropdown
              ariaLabel="Previous baseline report"
              placeholder="Select baseline report…"
              value={prevId}
              onChange={setPrevId}
              options={reports.map((r) => ({
                value: r.id,
                label: r.originalFilename.replace(/\.pdf$/i, '').replace(/_/g, ' '),
                description: `${r.reportDate ? formatDate(r.reportDate) : 'No date'}${r.reportedScore ? ` • Score ${r.reportedScore}` : ''}`,
                badge: r.isSynthetic ? 'Synthetic' : humanizeEnum(r.status),
                badgeTone: r.isSynthetic ? 'warning' : r.status === 'CONFIRMED' ? 'success' : 'neutral',
              }))}
            />
          </div>
          <div className="field-group">
            <label className="field-label">Latest (Verification) Report</label>
            <SelectDropdown
              ariaLabel="Latest verification report"
              placeholder="Select latest report…"
              value={latestId}
              onChange={setLatestId}
              options={reports.map((r) => ({
                value: r.id,
                label: r.originalFilename.replace(/\.pdf$/i, '').replace(/_/g, ' '),
                description: `${r.reportDate ? formatDate(r.reportDate) : 'No date'}${r.reportedScore ? ` • Score ${r.reportedScore}` : ''}`,
                badge: r.isSynthetic ? 'Synthetic' : humanizeEnum(r.status),
                badgeTone: r.isSynthetic ? 'warning' : r.status === 'CONFIRMED' ? 'success' : 'neutral',
              }))}
            />
          </div>
          <div>
            <Button onClick={runComparison} disabled={comparing || reports.length < 2} style={{ width: '100%' }}>
              <GitCompareArrows size={16} /> {comparing ? 'Comparing…' : 'Verify Changes'}
            </Button>
          </div>
        </div>
      </Card>

      {active && (
        <>
          {active.isSynthetic && (
            <AlertBanner tone="warning">
              {MANDATORY_DISCLAIMERS.SYNTHETIC_PDF} Verification results shown below compare synthetic demo reports.
            </AlertBanner>
          )}

          <div className="grid-4">
            <StatCard label="Verified Changes" value={String(active.verifiedCount)} meta="Reflected as expected" />
            <StatCard label="Partially Verified" value={String(active.partialCount)} meta="Improved, below target" />
            <StatCard label="Not Yet Reflected" value={String(active.notReflectedCount)} meta="Check reporting cut-off" />
            <StatCard label="Manual Review" value={String(active.manualReviewCount)} meta="Mismatched / new / missing" />
          </div>

          <Card
            title={`Comparison Summary: ${formatDate(active.previousReportDate)} → ${formatDate(active.latestReportDate)}`}
            subtitle={active.summaryText}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, marginBottom: 16, fontSize: 13 }}>
              <span>Total Balance: <strong className="num">{formatInr(active.previousTotalBal)} → {formatInr(active.latestTotalBal)}</strong></span>
              <span>Card Utilisation: <strong className="num">{formatPct(active.previousUtilPct)} → {formatPct(active.latestUtilPct)}</strong></span>
              <span>Reported Score: <strong className="num">{active.previousScore ?? '—'} → {active.latestScore ?? '—'}</strong></span>
            </div>

            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Account / Metric</th>
                    <th>Previous</th>
                    <th>Expected</th>
                    <th>Latest</th>
                    <th>Delta</th>
                    <th>Status</th>
                    <th>Explanation</th>
                  </tr>
                </thead>
                <tbody>
                  {active.changes.map((ch) => (
                    <tr key={ch.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{ch.accountLabel}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--color-text-muted)' }}>
                          {humanizeEnum(ch.fieldName)} • Match: {ch.matchConfidence}
                        </div>
                      </td>
                      <td className="num">{ch.previousValue ?? '—'}</td>
                      <td className="num">{ch.expectedValue ?? '—'}</td>
                      <td className="num" style={{ fontWeight: 600 }}>{ch.latestValue ?? '—'}</td>
                      <td className="num">{ch.observedDelta ?? '—'}</td>
                      <td>
                        <Badge tone={getVerificationTone(ch.verificationStatus)}>
                          {humanizeEnum(ch.verificationStatus)}
                        </Badge>
                      </td>
                      <td style={{ fontSize: 12.5, color: 'var(--color-text-secondary)', maxWidth: 290 }}>
                        {ch.explanation}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p style={{ fontSize: 11.5, color: 'var(--color-text-muted)', marginTop: 14 }}>
              {MANDATORY_DISCLAIMERS.VERIFICATION}
            </p>
          </Card>
        </>
      )}

      {comparisons.length > 1 && (
        <Card title="Historical Verification Timeline" subtitle="Past report comparisons">
          <div className="stack-sm">
            {comparisons.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => void loadAll(c.id)}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  width: '100%',
                  textAlign: 'left',
                  padding: '12px 14px',
                  borderRadius: 10,
                  border: `1px solid ${active?.id === c.id ? 'var(--color-link)' : 'var(--color-border)'}`,
                  background: 'var(--color-bg-surface)',
                  color: 'var(--color-text-primary)',
                  cursor: 'pointer',
                }}
              >
                <span style={{ fontWeight: 600, fontSize: 13.5 }}>
                  {formatDate(c.previousReportDate)} → {formatDate(c.latestReportDate)}
                </span>
                <span style={{ fontSize: 12.5, color: 'var(--color-text-secondary)' }}>
                  {c.verifiedCount} verified • {c.manualReviewCount} review
                </span>
              </button>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
};
