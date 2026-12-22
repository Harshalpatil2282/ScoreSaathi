import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CreditCard, Edit3, ShieldCheck } from 'lucide-react';
import { computeCardSafeToSpend } from '@scoresaathi/shared';
import { Badge, Button, Card, EmptyState, LoadingScreen, Modal, ProgressBar } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, extractApiError } from '../services/api';
import { formatDate, formatInr, formatPct, getAccountStatusTone, humanizeEnum } from '../utils/format';

interface AccountDetail {
  id: string;
  lenderName: string;
  maskedAccountNumber: string;
  accountType: string;
  accountStatus: string;
  currentBalance: number;
  creditLimit: number | null;
  overdueAmount: number;
  minimumDue: number | null;
  emiAmount: number | null;
  interestRateApr: number | null;
  utilisationPct: number | null;
  dueDayOfMonth: number | null;
  openedDate: string | null;
  daysPastDue: number;
  paymentStatusText: string | null;
  userNotes: string | null;
  paymentHistories: Array<{ monthYear: string; dpdCode: string; dpdDays: number }>;
}

export const AccountsPage: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const targetUtilPct = user?.targetUtilisationPct ?? 30;
  const [loading, setLoading] = useState(true);
  const [accounts, setAccounts] = useState<AccountDetail[]>([]);
  const [editing, setEditing] = useState<AccountDetail | null>(null);
  const [saving, setSaving] = useState(false);

  const [formState, setFormState] = useState({
    creditLimit: '',
    minimumDue: '',
    emiAmount: '',
    interestRateApr: '',
    dueDayOfMonth: '',
    userNotes: '',
  });

  const loadAccounts = async () => {
    try {
      setLoading(true);
      const res = await api.get('/accounts');
      setAccounts(res.data?.data ?? []);
    } catch (err) {
      showToast(extractApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAccounts();
  }, []);

  const openEdit = (acc: AccountDetail) => {
    setEditing(acc);
    setFormState({
      creditLimit: acc.creditLimit !== null ? String(acc.creditLimit) : '',
      minimumDue: acc.minimumDue !== null ? String(acc.minimumDue) : '',
      emiAmount: acc.emiAmount !== null ? String(acc.emiAmount) : '',
      interestRateApr: acc.interestRateApr !== null ? String(acc.interestRateApr) : '',
      dueDayOfMonth: acc.dueDayOfMonth !== null ? String(acc.dueDayOfMonth) : '',
      userNotes: acc.userNotes ?? '',
    });
  };

  const saveEdit = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      await api.patch(`/accounts/${editing.id}`, {
        creditLimit: formState.creditLimit ? Number(formState.creditLimit) : null,
        minimumDue: formState.minimumDue ? Number(formState.minimumDue) : null,
        emiAmount: formState.emiAmount ? Number(formState.emiAmount) : null,
        interestRateApr: formState.interestRateApr ? Number(formState.interestRateApr) : null,
        dueDayOfMonth: formState.dueDayOfMonth ? Number(formState.dueDayOfMonth) : null,
        userNotes: formState.userNotes || null,
      });
      showToast('Account details updated.', 'success');
      setEditing(null);
      await loadAccounts();
    } catch (err) {
      showToast(extractApiError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingScreen />;

  return (
    <div className="stack-lg">
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Credit Account Details</h1>
          <p className="page-subtitle">
            Inspect active and closed accounts from your latest confirmed report. Keep APRs and due dates accurate for sharper repayment planning.
          </p>
        </div>
        <Link to="/card-picker">
          <Button variant="secondary">
            <ShieldCheck size={15} /> Should I Swipe This?
          </Button>
        </Link>
      </div>

      {accounts.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CreditCard size={24} />}
            title="No accounts found"
            description="Upload and confirm a credit report to view individual card and loan accounts."
          />
        </Card>
      ) : (
        <div className="grid-2">
          {accounts.map((acc) => (
            <Card
              key={acc.id}
              title={acc.lenderName}
              subtitle={`${humanizeEnum(acc.accountType)} • ${acc.maskedAccountNumber}`}
              action={
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <Badge tone={getAccountStatusTone(acc.accountStatus)}>{humanizeEnum(acc.accountStatus)}</Badge>
                  <Button variant="ghost" size="sm" onClick={() => openEdit(acc)}>
                    <Edit3 size={14} /> Edit
                  </Button>
                </div>
              }
            >
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12, marginBottom: 14 }}>
                <div>
                  <div style={{ fontSize: 11.5, color: 'var(--color-text-muted)' }}>Current Balance</div>
                  <div className="num" style={{ fontSize: 19, fontWeight: 700 }}>{formatInr(acc.currentBalance)}</div>
                </div>
                <div>
                  <div style={{ fontSize: 11.5, color: 'var(--color-text-muted)' }}>
                    {acc.accountType === 'CREDIT_CARD' ? 'Credit Limit' : 'Sanctioned / High Credit'}
                  </div>
                  <div className="num" style={{ fontSize: 19, fontWeight: 700 }}>{formatInr(acc.creditLimit)}</div>
                </div>
              </div>

              {acc.accountType === 'CREDIT_CARD' && (() => {
                const safe = computeCardSafeToSpend(
                  {
                    id: acc.id,
                    lenderName: acc.lenderName,
                    maskedAccountNumber: acc.maskedAccountNumber,
                    accountType: 'CREDIT_CARD',
                    accountStatus: acc.accountStatus as Parameters<typeof computeCardSafeToSpend>[0]['accountStatus'],
                    currentBalance: acc.currentBalance,
                    creditLimit: acc.creditLimit,
                    overdueAmount: acc.overdueAmount,
                    daysPastDue: acc.daysPastDue,
                    interestRateApr: acc.interestRateApr,
                  },
                  targetUtilPct,
                );
                return (
                  <div style={{ marginBottom: 14 }}>
                    {acc.utilisationPct !== null && (
                      <>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 6 }}>
                          <span>Utilisation (target {targetUtilPct}%)</span>
                          <strong className="num">{formatPct(acc.utilisationPct)}</strong>
                        </div>
                        <ProgressBar
                          valuePct={acc.utilisationPct}
                          tone={acc.utilisationPct <= targetUtilPct ? 'teal' : acc.utilisationPct <= 50 ? 'amber' : 'danger'}
                        />
                      </>
                    )}
                    <div
                      style={{
                        marginTop: 10,
                        padding: '9px 12px',
                        borderRadius: 10,
                        background:
                          safe.status === 'SAFE'
                            ? 'var(--color-success-bg)'
                            : safe.status === 'PAUSE_OVERDUE' || safe.status === 'OVER_LIMIT'
                              ? 'var(--color-danger-bg)'
                              : 'var(--color-warning-bg)',
                        border: `1px solid ${
                          safe.status === 'SAFE'
                            ? 'var(--color-success-border)'
                            : safe.status === 'PAUSE_OVERDUE' || safe.status === 'OVER_LIMIT'
                              ? 'var(--color-danger-border)'
                              : 'var(--color-warning-border)'
                        }`,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        flexWrap: 'wrap',
                        fontSize: 12.5,
                      }}
                    >
                      <span style={{ fontWeight: 700, color: safe.status === 'SAFE' ? 'var(--color-success-text)' : safe.status === 'PAUSE_OVERDUE' || safe.status === 'OVER_LIMIT' ? 'var(--color-danger-text)' : 'var(--color-warning-title)' }}>
                        {safe.headline}
                      </span>
                      <span style={{ fontSize: 11.5, color: 'var(--color-text-secondary)' }}>
                        Safe-to-Spend
                      </span>
                    </div>
                  </div>
                );
              })()}

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: 12.5, color: 'var(--color-text-secondary)', borderTop: '1px solid var(--color-border)', paddingTop: 12 }}>
                <span>Overdue: <strong className="num" style={{ color: acc.overdueAmount > 0 ? 'var(--color-danger-main)' : 'inherit' }}>{formatInr(acc.overdueAmount)}</strong></span>
                {acc.minimumDue ? <span>Min due: <strong className="num">{formatInr(acc.minimumDue)}</strong></span> : null}
                {acc.emiAmount ? <span>EMI: <strong className="num">{formatInr(acc.emiAmount)}</strong></span> : null}
                <span>APR: <strong className="num">{acc.interestRateApr ? `${acc.interestRateApr}%` : '—'}</strong></span>
                <span>Due day: <strong>{acc.dueDayOfMonth ?? '—'}</strong></span>
                <span>Opened: <strong>{formatDate(acc.openedDate)}</strong></span>
              </div>

              {acc.paymentHistories && acc.paymentHistories.length > 0 && (
                <div style={{ marginTop: 14 }}>
                  <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-text-muted)', marginBottom: 6 }}>
                    Reported Payment History (DPD)
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {acc.paymentHistories.slice(0, 6).map((h) => (
                      <Badge key={h.monthYear} tone={h.dpdDays === 0 ? 'success' : 'danger'}>
                        {h.monthYear}: {h.dpdCode}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <Modal open={Boolean(editing)} title={`Edit ${editing?.lenderName ?? 'Account'}`} onClose={() => setEditing(null)}>
        <div className="form-grid">
          <div className="field-group">
            <label className="field-label">Credit Limit (₹)</label>
            <input type="number" className="input num" value={formState.creditLimit} onChange={(e) => setFormState({ ...formState, creditLimit: e.target.value })} />
          </div>
          <div className="field-group">
            <label className="field-label">Minimum Due (₹)</label>
            <input type="number" className="input num" value={formState.minimumDue} onChange={(e) => setFormState({ ...formState, minimumDue: e.target.value })} />
          </div>
          <div className="field-group">
            <label className="field-label">Monthly EMI (₹)</label>
            <input type="number" className="input num" value={formState.emiAmount} onChange={(e) => setFormState({ ...formState, emiAmount: e.target.value })} />
          </div>
          <div className="field-group">
            <label className="field-label">Interest Rate (APR %)</label>
            <input type="number" step="0.1" className="input num" value={formState.interestRateApr} onChange={(e) => setFormState({ ...formState, interestRateApr: e.target.value })} />
          </div>
          <div className="field-group">
            <label className="field-label">Due Day of Month (1–31)</label>
            <input type="number" min={1} max={31} className="input num" value={formState.dueDayOfMonth} onChange={(e) => setFormState({ ...formState, dueDayOfMonth: e.target.value })} />
          </div>
          <div className="field-group" style={{ gridColumn: '1 / -1' }}>
            <label className="field-label">Notes</label>
            <textarea className="textarea" value={formState.userNotes} onChange={(e) => setFormState({ ...formState, userNotes: e.target.value })} />
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
          <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
          <Button onClick={saveEdit} disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</Button>
        </div>
      </Modal>
    </div>
  );
};
