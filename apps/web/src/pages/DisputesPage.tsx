import React, { useEffect, useState } from 'react';
import { Plus, Scale, Sparkles } from 'lucide-react';
import {
  CREDIT_BUREAUS,
  DISPUTE_STATUSES,
  RBI_DISPUTE_RULES,
  type CreditBureau,
  type DisputeStatus,
} from '@scoresaathi/shared';
import { AlertBanner, Badge, Button, Card, LoadingScreen, Modal } from '../components/ui';
import { SelectDropdown } from '../components/SelectDropdown';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, extractApiError } from '../services/api';
import { formatDate, humanizeEnum } from '../utils/format';

interface DisputeItem {
  id: string;
  bureauName: string;
  lenderName: string;
  maskedAccountNumber: string | null;
  issueCategory: string;
  issueSummary: string;
  reportedValue: string | null;
  expectedValue: string | null;
  draftLetter: string | null;
  status: DisputeStatus;
  complaintReferenceNumber: string | null;
  submittedDate: string | null;
  eligibility: {
    daysSinceSubmission: number | null;
    lenderWindowDueDate: string | null;
    totalWindowDueDate: string | null;
    isPastTotalWindow: boolean;
    potentialCompensationInr: number;
    label: string;
    disclaimer: string;
  };
}

export const DisputesPage: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [disputes, setDisputes] = useState<DisputeItem[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    bureauName: 'CIBIL' as CreditBureau,
    lenderName: '',
    maskedAccountNumber: '',
    issueCategory: 'Payment History Discrepancy',
    issueSummary: '',
    reportedValue: '',
    expectedValue: '',
    draftLetter: '',
    confirmAccuracyAttestation: false,
  });

  const loadDisputes = async () => {
    try {
      setLoading(true);
      const res = await api.get('/disputes');
      setDisputes(res.data?.data ?? []);
    } catch (err) {
      showToast(extractApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDisputes();
  }, []);

  const generateDraft = async () => {
    if (!form.lenderName || !form.issueSummary) {
      showToast('Enter lender name and suspected issue summary first.', 'error');
      return;
    }
    setDrafting(true);
    try {
      const res = await api.post('/ai/explain', {
        type: 'DISPUTE_DRAFT',
        language: user?.preferredLanguage || 'en',
        disputeContext: {
          lenderName: form.lenderName,
          maskedAccountNumber: form.maskedAccountNumber || 'XXXX',
          bureauName: form.bureauName,
          issueCategory: form.issueCategory,
          userConfirmedFacts: form.issueSummary,
          reportedValue: form.reportedValue || undefined,
          expectedValue: form.expectedValue || undefined,
        },
      });
      setForm((prev) => ({ ...prev, draftLetter: res.data?.data?.text ?? '' }));
      showToast('Draft generated — review carefully before submitting manually.', 'success');
    } catch (err) {
      showToast(extractApiError(err), 'error');
    } finally {
      setDrafting(false);
    }
  };

  const createDispute = async () => {
    if (!form.confirmAccuracyAttestation) {
      showToast('Please confirm the accuracy attestation checkbox.', 'error');
      return;
    }
    setSaving(true);
    try {
      await api.post('/disputes', form);
      showToast('Dispute draft saved for manual submission.', 'success');
      setShowCreate(false);
      await loadDisputes();
    } catch (err) {
      showToast(extractApiError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (id: string, status: DisputeStatus) => {
    try {
      const patch: Record<string, unknown> = { status };
      if (status === 'SUBMITTED_TO_LENDER' || status === 'SUBMITTED_TO_BUREAU') {
        patch.submittedDate = new Date().toISOString().slice(0, 10);
      }
      await api.patch(`/disputes/${id}`, patch);
      showToast('Dispute status updated.', 'success');
      await loadDisputes();
    } catch (err) {
      showToast(extractApiError(err), 'error');
    }
  };

  if (loading) return <LoadingScreen />;

  return (
    <div className="stack-lg">
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Dispute Management</h1>
          <p className="page-subtitle">
            Draft verification letters for genuinely inaccurate entries and track manual submissions. ScoreSaathi never auto-submits disputes.
          </p>
        </div>
        <Button onClick={() => setShowCreate(true)}>
          <Plus size={16} /> New Dispute Draft
        </Button>
      </div>

      <AlertBanner tone="info" title={`RBI Reference Timeline (${RBI_DISPUTE_RULES.CIRCULAR_REF})`}>
        Disputes have a 30-calendar-day reference window (21 days for the lender + 9 days for the bureau). Beyond 30 days, RBI rules allow ₹{RBI_DISPUTE_RULES.COMPENSATION_PER_DELAY_DAY_INR}/day compensation. {RBI_DISPUTE_RULES.DISCLAIMER}
      </AlertBanner>

      {disputes.length === 0 ? (
        <Card>
          <div style={{ textAlign: 'center', padding: 32, color: 'var(--color-text-secondary)' }}>
            <Scale size={28} color="var(--color-link)" style={{ marginBottom: 10 }} />
            <p>No disputes logged yet. Only raise a dispute for information you genuinely believe is inaccurate.</p>
          </div>
        </Card>
      ) : (
        <div className="stack-md">
          {disputes.map((d) => (
            <Card
              key={d.id}
              title={`${d.lenderName} — ${d.issueCategory}`}
              subtitle={`${humanizeEnum(d.bureauName)} • ${d.maskedAccountNumber ?? 'No masked no.'}`}
              action={
                <SelectDropdown
                  ariaLabel="Dispute status"
                  compact
                  width={210}
                  value={d.status}
                  onChange={(val) => void updateStatus(d.id, val as DisputeStatus)}
                  options={DISPUTE_STATUSES.map((st) => ({
                    value: st,
                    label: humanizeEnum(st),
                  }))}
                />
              }
            >
              <p style={{ fontSize: 13.5, marginBottom: 10 }}>{d.issueSummary}</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: 12.5, color: 'var(--color-text-secondary)', marginBottom: 10 }}>
                <span>Reported: <strong>{d.reportedValue ?? '—'}</strong></span>
                <span>Expected: <strong>{d.expectedValue ?? '—'}</strong></span>
                <span>Submitted: <strong>{formatDate(d.submittedDate)}</strong></span>
                <Badge tone={d.eligibility.isPastTotalWindow ? 'danger' : 'info'}>
                  {d.eligibility.label}
                </Badge>
              </div>
              {d.draftLetter && (
                <details style={{ marginTop: 10 }}>
                  <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 600, color: 'var(--color-navy-700)' }}>
                    View / Copy Draft Letter
                  </summary>
                  <pre
                    style={{
                      whiteSpace: 'pre-wrap',
                      fontFamily: 'inherit',
                      fontSize: 12.5,
                      background: 'var(--color-bg-app)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 10,
                      padding: 14,
                      marginTop: 8,
                    }}
                  >
                    {d.draftLetter}
                  </pre>
                </details>
              )}
            </Card>
          ))}
        </div>
      )}

      <Modal open={showCreate} title="Create Dispute Draft" onClose={() => setShowCreate(false)}>
        <div className="stack-md">
          <div className="form-grid">
            <div className="field-group">
              <label className="field-label">Bureau</label>
              <SelectDropdown
                ariaLabel="Credit bureau"
                value={form.bureauName}
                onChange={(val) => setForm({ ...form, bureauName: val as CreditBureau })}
                options={CREDIT_BUREAUS.map((b) => ({ value: b, label: humanizeEnum(b) }))}
              />
            </div>
            <div className="field-group">
              <label className="field-label">Lender Name</label>
              <input className="input" value={form.lenderName} onChange={(e) => setForm({ ...form, lenderName: e.target.value })} />
            </div>
            <div className="field-group">
              <label className="field-label">Masked Account Number</label>
              <input className="input" placeholder="XXXX-4521" value={form.maskedAccountNumber} onChange={(e) => setForm({ ...form, maskedAccountNumber: e.target.value })} />
            </div>
            <div className="field-group">
              <label className="field-label">Issue Category</label>
              <input className="input" value={form.issueCategory} onChange={(e) => setForm({ ...form, issueCategory: e.target.value })} />
            </div>
            <div className="field-group">
              <label className="field-label">Reported Value</label>
              <input className="input" value={form.reportedValue} onChange={(e) => setForm({ ...form, reportedValue: e.target.value })} />
            </div>
            <div className="field-group">
              <label className="field-label">Expected Value</label>
              <input className="input" value={form.expectedValue} onChange={(e) => setForm({ ...form, expectedValue: e.target.value })} />
            </div>
          </div>

          <div className="field-group">
            <label className="field-label">Confirmed Facts / Suspected Error</label>
            <textarea className="textarea" value={form.issueSummary} onChange={(e) => setForm({ ...form, issueSummary: e.target.value })} />
          </div>

          <div>
            <Button type="button" variant="teal" size="sm" onClick={generateDraft} disabled={drafting}>
              <Sparkles size={14} /> {drafting ? 'Generating Draft…' : 'Draft Letter with ScoreSaathi AI'}
            </Button>
          </div>

          <div className="field-group">
            <label className="field-label">Dispute Letter Draft (Editable)</label>
            <textarea className="textarea" style={{ minHeight: 150 }} value={form.draftLetter} onChange={(e) => setForm({ ...form, draftLetter: e.target.value })} />
          </div>

          <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 12.5, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={form.confirmAccuracyAttestation}
              onChange={(e) => setForm({ ...form, confirmAccuracyAttestation: e.target.checked })}
              style={{ marginTop: 2 }}
            />
            <span>I confirm I am raising this draft only for information I genuinely believe is inaccurate—not against accurate negative records.</span>
          </label>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <Button variant="secondary" onClick={() => setShowCreate(false)}>Cancel</Button>
            <Button onClick={createDispute} disabled={saving}>{saving ? 'Saving…' : 'Save Draft'}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
