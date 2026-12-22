import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Plus, Trash2 } from 'lucide-react';
import {
  ACCOUNT_STATUSES,
  ACCOUNT_TYPES,
  CREDIT_BUREAUS,
  type AccountStatus,
  type AccountType,
  type CreditAnalysisSummary,
  type CreditBureau,
} from '@scoresaathi/shared';
import { AlertBanner, Badge, Button, Card, LoadingScreen } from '../components/ui';
import { SelectDropdown } from '../components/SelectDropdown';
import { useToast } from '../context/ToastContext';
import { api, extractApiError } from '../services/api';
import { formatDate, getPriorityTone, humanizeEnum } from '../utils/format';

interface EditableAccount {
  lenderName: string;
  maskedAccountNumber: string;
  accountType: AccountType;
  ownershipType?: 'INDIVIDUAL' | 'JOINT' | 'GUARANTOR' | 'OTHER';
  currentBalance: number;
  creditLimit: number | null;
  overdueAmount: number;
  minimumDue: number | null;
  emiAmount: number | null;
  interestRateApr: number | null;
  dueDayOfMonth: number | null;
  nextDueDate?: string | null;
  openedDate?: string | null;
  closedDate?: string | null;
  lastPaymentDate?: string | null;
  lastPaymentAmount?: number | null;
  paymentStatusText?: string | null;
  accountStatus: AccountStatus;
  daysPastDue: number;
  dpdHistory?: Array<{ month: string; dpdCode: string; dpdDays: number }>;
}

interface ReportEnquiryItem {
  enquirerName: string;
  enquiryDate: string;
  enquiryPurpose: string;
  enquiryAmount?: number | null;
}

interface ReportSummaryOption {
  id: string;
  originalFilename: string;
  bureauName: string;
  reportDate: string | null;
  status: string;
}

export const ReportReviewPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [reports, setReports] = useState<ReportSummaryOption[]>([]);
  const [selectedId, setSelectedId] = useState<string>(searchParams.get('reportId') || '');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [bureauName, setBureauName] = useState<CreditBureau>('OTHER');
  const [reportDate, setReportDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [reportedScore, setReportedScore] = useState<string>('');
  const [isSynthetic, setIsSynthetic] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [accounts, setAccounts] = useState<EditableAccount[]>([]);
  const [enquiries, setEnquiries] = useState<ReportEnquiryItem[]>([]);
  const [analysis, setAnalysis] = useState<CreditAnalysisSummary | null>(null);
  const [status, setStatus] = useState<string>('');

  useEffect(() => {
    const loadReports = async () => {
      try {
        const res = await api.get('/reports');
        const list: ReportSummaryOption[] = res.data?.data ?? [];
        setReports(list);
        const initial = searchParams.get('reportId') || list[0]?.id || '';
        setSelectedId(initial);
      } catch (err) {
        setError(extractApiError(err));
      } finally {
        setLoading(false);
      }
    };
    void loadReports();
  }, [searchParams]);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    const loadDetail = async () => {
      try {
        setError(null);
        const res = await api.get(`/reports/${selectedId}`);
        const d = res.data?.data;
        if (!active || !d) return;

        setStatus(d.status);
        setWarnings(Array.isArray(d.warnings) ? d.warnings : []);
        setAnalysis(d.analysis ?? null);

        const source = d.status === 'CONFIRMED' ? d : d.extractedDraft || d;
        setBureauName((source.bureauName || d.bureauName || 'OTHER') as CreditBureau);
        setReportDate(source.reportDate || d.reportDate || new Date().toISOString().slice(0, 10));
        setReportedScore(
          source.reportedScore !== null && source.reportedScore !== undefined
            ? String(source.reportedScore)
            : d.reportedScore !== null && d.reportedScore !== undefined
              ? String(d.reportedScore)
              : '',
        );
        setIsSynthetic(Boolean(source.isSynthetic ?? d.isSynthetic));

        const srcEnquiries = Array.isArray(source.enquiries) ? source.enquiries : [];
        setEnquiries(
          srcEnquiries.map((e: ReportEnquiryItem) => ({
            enquirerName: e.enquirerName,
            enquiryDate: e.enquiryDate,
            enquiryPurpose: e.enquiryPurpose,
            enquiryAmount: e.enquiryAmount ?? null,
          })),
        );

        const srcAccounts = Array.isArray(source.accounts) ? source.accounts : [];
        setAccounts(
          srcAccounts.map((a: EditableAccount & { paymentHistories?: Array<{ monthYear: string; dpdCode: string; dpdDays: number }> }) => ({
            lenderName: a.lenderName ?? '',
            maskedAccountNumber: a.maskedAccountNumber ?? 'XXXX',
            accountType: (a.accountType ?? 'CREDIT_CARD') as AccountType,
            ownershipType: a.ownershipType ?? 'INDIVIDUAL',
            currentBalance: Number(a.currentBalance ?? 0),
            creditLimit: a.creditLimit !== null && a.creditLimit !== undefined ? Number(a.creditLimit) : null,
            overdueAmount: Number(a.overdueAmount ?? 0),
            minimumDue: a.minimumDue !== null && a.minimumDue !== undefined ? Number(a.minimumDue) : null,
            emiAmount: a.emiAmount !== null && a.emiAmount !== undefined ? Number(a.emiAmount) : null,
            interestRateApr:
              a.interestRateApr !== null && a.interestRateApr !== undefined ? Number(a.interestRateApr) : null,
            dueDayOfMonth: a.dueDayOfMonth ?? null,
            nextDueDate: a.nextDueDate ?? null,
            openedDate: a.openedDate ?? null,
            closedDate: a.closedDate ?? null,
            lastPaymentDate: a.lastPaymentDate ?? null,
            lastPaymentAmount: a.lastPaymentAmount ?? null,
            paymentStatusText: a.paymentStatusText ?? null,
            accountStatus: (a.accountStatus ?? 'ACTIVE') as AccountStatus,
            daysPastDue: Number(a.daysPastDue ?? 0),
            dpdHistory: Array.isArray(a.dpdHistory)
              ? a.dpdHistory
              : Array.isArray(a.paymentHistories)
                ? a.paymentHistories.map((h) => ({ month: h.monthYear, dpdCode: h.dpdCode, dpdDays: h.dpdDays }))
                : undefined,
          })),
        );
      } catch (err) {
        if (active) setError(extractApiError(err));
      }
    };
    void loadDetail();
    return () => {
      active = false;
    };
  }, [selectedId]);

  const updateAccount = (index: number, patch: Partial<EditableAccount>) => {
    setAccounts((prev) => prev.map((a, i) => (i === index ? { ...a, ...patch } : a)));
  };

  const addAccount = () => {
    setAccounts((prev) => [
      ...prev,
      {
        lenderName: '',
        maskedAccountNumber: 'XXXX-',
        accountType: 'CREDIT_CARD',
        currentBalance: 0,
        creditLimit: 50000,
        overdueAmount: 0,
        minimumDue: 0,
        emiAmount: 0,
        interestRateApr: 36,
        dueDayOfMonth: 10,
        accountStatus: 'ACTIVE',
        daysPastDue: 0,
      },
    ]);
  };

  const confirmReport = async () => {
    if (!selectedId) return;
    setError(null);
    setSaving(true);
    try {
      const scoreVal = reportedScore.trim() ? Number(reportedScore) : null;
      await api.patch(`/reports/${selectedId}/confirm`, {
        bureauName,
        reportDate,
        reportedScore: scoreVal && !Number.isNaN(scoreVal) ? scoreVal : null,
        isSynthetic,
        accounts: accounts.map((a) => ({
          ...a,
          ownershipType: a.ownershipType ?? 'INDIVIDUAL',
        })),
        enquiries,
      });
      showToast('Credit report confirmed and analysed!', 'success');
      const res = await api.get(`/reports/${selectedId}`);
      setStatus(res.data?.data?.status ?? 'CONFIRMED');
      setAnalysis(res.data?.data?.analysis ?? null);
    } catch (err) {
      setError(extractApiError(err, 'Please verify all required account fields.'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingScreen />;

  return (
    <div className="stack-lg">
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Report Review & Analysis</h1>
          <p className="page-subtitle">
            Verify and correct every extracted figure before confirming. Never skip manual review for automated extraction.
          </p>
        </div>
        {reports.length > 0 && (
          <SelectDropdown
            ariaLabel="Select credit report"
            width={340}
            maxMenuWidth={440}
            value={selectedId}
            onChange={(val) => {
              setSelectedId(val);
              setSearchParams({ reportId: val });
            }}
            options={reports.map((r) => ({
              value: r.id,
              label: r.originalFilename.replace(/\.pdf$/i, '').replace(/_/g, ' '),
              description: r.reportDate ? `Report date: ${formatDate(r.reportDate)}` : 'Draft — review required',
              badge: r.status === 'CONFIRMED' ? 'Confirmed' : r.status === 'NEEDS_MANUAL_ENTRY' ? 'Manual Entry' : humanizeEnum(r.status),
              badgeTone: r.status === 'CONFIRMED' ? 'success' : 'warning',
            }))}
          />
        )}
      </div>

      {error && <AlertBanner tone="danger">{error}</AlertBanner>}

      {warnings.length > 0 && (
        <AlertBanner tone="warning" title="Extraction Notices">
          <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </AlertBanner>
      )}

      {selectedId && (
        <>
          <Card
            title="Report Metadata"
            subtitle={`Current status: ${humanizeEnum(status || 'DRAFT')}`}
            action={<Badge tone={status === 'CONFIRMED' ? 'success' : 'warning'}>{humanizeEnum(status)}</Badge>}
          >
            <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
              <div className="field-group">
                <label className="field-label">Bureau</label>
                <SelectDropdown
                  ariaLabel="Credit bureau"
                  value={bureauName}
                  onChange={(val) => setBureauName(val as CreditBureau)}
                  options={CREDIT_BUREAUS.map((b) => ({
                    value: b,
                    label: b === 'SYNTHETIC_DEMO' ? 'Synthetic Demo' : humanizeEnum(b),
                  }))}
                />
              </div>
              <div className="field-group">
                <label className="field-label">Report Date</label>
                <input type="date" className="input" value={reportDate} onChange={(e) => setReportDate(e.target.value)} />
              </div>
              <div className="field-group">
                <label className="field-label">Reported Score (300–900)</label>
                <input
                  type="number"
                  min={300}
                  max={900}
                  className="input num"
                  placeholder="Optional"
                  value={reportedScore}
                  onChange={(e) => setReportedScore(e.target.value)}
                />
              </div>
              <div className="field-group" style={{ justifyContent: 'flex-end' }}>
                <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, cursor: 'pointer', paddingBottom: 10 }}>
                  <input type="checkbox" checked={isSynthetic} onChange={(e) => setIsSynthetic(e.target.checked)} />
                  Synthetic demo report
                </label>
              </div>
            </div>
          </Card>

          <Card
            title={`Credit Accounts (${accounts.length})`}
            subtitle="Edit balances, limits, minimum dues, EMIs, APR, and due days before saving"
            action={
              <Button variant="secondary" size="sm" onClick={addAccount}>
                <Plus size={14} /> Add account
              </Button>
            }
          >
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Lender</th>
                    <th>Masked No.</th>
                    <th>Type</th>
                    <th>Status</th>
                    <th>Balance (₹)</th>
                    <th>Limit (₹)</th>
                    <th>Overdue (₹)</th>
                    <th>Min Due / EMI (₹)</th>
                    <th>APR %</th>
                    <th>Due Day</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((acc, idx) => (
                    <tr key={idx}>
                      <td>
                        <input
                          className="input"
                          style={{ minWidth: 130 }}
                          value={acc.lenderName}
                          onChange={(e) => updateAccount(idx, { lenderName: e.target.value })}
                        />
                      </td>
                      <td>
                        <input
                          className="input"
                          style={{ minWidth: 120 }}
                          value={acc.maskedAccountNumber}
                          onChange={(e) => updateAccount(idx, { maskedAccountNumber: e.target.value })}
                        />
                      </td>
                      <td>
                        <SelectDropdown
                          compact
                          ariaLabel="Account type"
                          minWidth={150}
                          value={acc.accountType}
                          onChange={(val) => updateAccount(idx, { accountType: val as AccountType })}
                          options={ACCOUNT_TYPES.map((t) => ({ value: t, label: humanizeEnum(t) }))}
                        />
                      </td>
                      <td>
                        <SelectDropdown
                          compact
                          ariaLabel="Account status"
                          minWidth={128}
                          value={acc.accountStatus}
                          onChange={(val) => updateAccount(idx, { accountStatus: val as AccountStatus })}
                          options={ACCOUNT_STATUSES.map((s) => ({
                            value: s,
                            label: humanizeEnum(s),
                            badgeTone: s === 'ACTIVE' ? 'success' : s === 'OVERDUE' || s === 'WRITTEN_OFF' ? 'danger' : 'neutral',
                          }))}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          className="input num"
                          style={{ width: 110 }}
                          value={acc.currentBalance}
                          onChange={(e) => updateAccount(idx, { currentBalance: Number(e.target.value) || 0 })}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          className="input num"
                          style={{ width: 110 }}
                          value={acc.creditLimit ?? ''}
                          onChange={(e) => updateAccount(idx, { creditLimit: e.target.value ? Number(e.target.value) : null })}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          className="input num"
                          style={{ width: 95 }}
                          value={acc.overdueAmount}
                          onChange={(e) => updateAccount(idx, { overdueAmount: Number(e.target.value) || 0 })}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          className="input num"
                          style={{ width: 105 }}
                          value={acc.accountType === 'CREDIT_CARD' ? (acc.minimumDue ?? '') : (acc.emiAmount ?? '')}
                          onChange={(e) => {
                            const val = e.target.value ? Number(e.target.value) : null;
                            if (acc.accountType === 'CREDIT_CARD') updateAccount(idx, { minimumDue: val });
                            else updateAccount(idx, { emiAmount: val });
                          }}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          step="0.1"
                          className="input num"
                          style={{ width: 78 }}
                          value={acc.interestRateApr ?? ''}
                          onChange={(e) => updateAccount(idx, { interestRateApr: e.target.value ? Number(e.target.value) : null })}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min={1}
                          max={31}
                          className="input num"
                          style={{ width: 68 }}
                          value={acc.dueDayOfMonth ?? ''}
                          onChange={(e) => updateAccount(idx, { dueDayOfMonth: e.target.value ? Number(e.target.value) : null })}
                        />
                      </td>
                      <td>
                        <button
                          type="button"
                          aria-label="Remove account"
                          onClick={() => setAccounts((prev) => prev.filter((_, i) => i !== idx))}
                          style={{ background: 'none', border: 'none', color: 'var(--color-danger-main)', cursor: 'pointer' }}
                        >
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ marginTop: 18, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <span style={{ fontSize: 12.5, color: 'var(--color-text-muted)' }}>
                Confirming saves accounts securely to PostgreSQL and refreshes your deterministic credit analysis.
              </span>
              <div style={{ display: 'flex', gap: 10 }}>
                <Button onClick={confirmReport} disabled={saving}>
                  <CheckCircle2 size={16} /> {saving ? 'Confirming…' : 'Confirm & Save Report'}
                </Button>
                {status === 'CONFIRMED' && (
                  <Button variant="teal" onClick={() => navigate('/planner')}>
                    Proceed to Planner
                  </Button>
                )}
              </div>
            </div>
          </Card>

          {analysis && (
            <Card
              title="Rule-Based Credit Analysis"
              subtitle={`Generated deterministically from confirmed report dated ${formatDate(analysis.reportDate)}`}
            >
              <div className="stack-md">
                {analysis.observations.map((obs) => (
                  <div
                    key={obs.id}
                    style={{
                      padding: 16,
                      borderRadius: 12,
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-bg-app)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 6 }}>
                      <div style={{ fontWeight: 700, fontSize: 14.5 }}>{obs.title}</div>
                      <Badge tone={getPriorityTone(obs.priority)}>{obs.priority}</Badge>
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--color-text-secondary)', marginBottom: 6 }}>
                      <strong>Account:</strong> {obs.accountLabel ?? 'Portfolio'} • <strong>Observed:</strong> {obs.actualValue}
                    </div>
                    <p style={{ fontSize: 13, color: 'var(--color-text-primary)', marginBottom: 4 }}>
                      <strong>Why it matters:</strong> {obs.whyItMatters}
                    </p>
                    <p style={{ fontSize: 13, color: 'var(--color-teal-700)', marginBottom: 4 }}>
                      <strong>Next action:</strong> {obs.recommendedAction}
                    </p>
                    <p style={{ fontSize: 11.5, color: 'var(--color-text-muted)' }}>
                      <strong>Limitation:</strong> {obs.limitations}
                    </p>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
};
