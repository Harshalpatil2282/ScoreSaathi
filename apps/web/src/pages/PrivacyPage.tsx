import React, { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { AlertBanner, Badge, Button, Card, LoadingScreen } from '../components/ui';
import { ToggleSwitch } from '../components/SelectDropdown';
import { useToast } from '../context/ToastContext';
import { api, extractApiError } from '../services/api';
import { formatDate } from '../utils/format';

interface ConsentRecord {
  consentType: string;
  granted: boolean;
  grantedAt: string | null;
  revokedAt: string | null;
}

const CONSENT_DESCRIPTIONS: Record<string, { title: string; desc: string }> = {
  DATA_PROCESSING: {
    title: 'Core Credit Data Processing',
    desc: 'Allows ScoreSaathi to run deterministic credit analysis, payment allocation, and report comparisons on your confirmed data.',
  },
  PDF_STORAGE: {
    title: 'Private PDF Storage',
    desc: 'Stores uploaded PDF credit reports outside PostgreSQL in private encrypted object storage.',
  },
  AI_ANALYSIS: {
    title: 'De-Identified ScoreSaathi AI Explanations',
    desc: 'Allows sending anonymised summaries (never PAN, passwords, OTPs, or raw PDFs) to ScoreSaathi AI for educational explanations and dispute drafts.',
  },
  REMINDERS: {
    title: 'In-App Payment Reminders',
    desc: 'Generates scheduled reminders for upcoming due dates, suggested payment windows, and RBI reporting reference dates.',
  },
  MARKETING_COMMUNICATIONS: {
    title: 'Product Updates & Tips',
    desc: 'Optional future communications about new ScoreSaathi features.',
  },
};

export const PrivacyPage: React.FC = () => {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [consents, setConsents] = useState<ConsentRecord[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.get('/users/me');
        setConsents(res.data?.data?.consents ?? []);
      } catch (err) {
        showToast(extractApiError(err), 'error');
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  const toggleConsent = (consentType: string) => {
    setConsents((prev) =>
      prev.map((c) => (c.consentType === consentType ? { ...c, granted: !c.granted } : c)),
    );
  };

  const saveConsents = async () => {
    setSaving(true);
    try {
      await api.patch('/users/me', {
        consents: consents.map((c) => ({ consentType: c.consentType, granted: c.granted })),
      });
      showToast('Privacy consent preferences saved.', 'success');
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
          <h1 className="page-title">Privacy & Consent</h1>
          <p className="page-subtitle">Control exactly how ScoreSaathi stores, analyses, and explains your financial data.</p>
        </div>
      </div>

      <AlertBanner tone="info" title="Transparency Notice">
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
          <ShieldCheck size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>
            ScoreSaathi implements technical safeguards (encryption, user isolation, private object storage, audit logs), but does not claim formal legal certification. Before public production launch, legal review under India’s DPDP Act and applicable RBI guidelines is required.
          </span>
        </div>
      </AlertBanner>

      <Card title="Consent Controls">
        <div className="stack-md">
          {consents.map((c) => {
            const info = CONSENT_DESCRIPTIONS[c.consentType] ?? { title: c.consentType, desc: '' };
            return (
              <div
                key={c.consentType}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 16,
                  padding: '14px 16px',
                  borderRadius: 12,
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-bg-app)',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <strong style={{ fontSize: 14 }}>{info.title}</strong>
                    <Badge tone={c.granted ? 'success' : 'neutral'}>{c.granted ? 'Enabled' : 'Disabled'}</Badge>
                  </div>
                  <p style={{ fontSize: 12.5, color: 'var(--color-text-secondary)', marginTop: 4 }}>{info.desc}</p>
                  {c.grantedAt && (
                    <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>
                      Last granted: {formatDate(c.grantedAt)}
                    </span>
                  )}
                </div>
                <ToggleSwitch
                  checked={c.granted}
                  onChange={() => toggleConsent(c.consentType)}
                  ariaLabel={`Toggle ${info.title}`}
                />
              </div>
            );
          })}
          <div>
            <Button onClick={saveConsents} disabled={saving}>{saving ? 'Saving…' : 'Save Consent Preferences'}</Button>
          </div>
        </div>
      </Card>
    </div>
  );
};
