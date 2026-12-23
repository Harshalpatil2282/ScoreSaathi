import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LANGUAGE_LABELS, SUPPORTED_LANGUAGES, type SupportedLanguage } from '@scoresaathi/shared';
import { AlertBanner, Button, Card, LoadingScreen, Modal } from '../components/ui';
import { SelectDropdown } from '../components/SelectDropdown';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, extractApiError } from '../services/api';

export const SettingsPage: React.FC = () => {
  const { refreshUser, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    city: '',
    state: '',
    preferredLanguage: 'en' as SupportedLanguage,
    monthlyIncomeInr: '',
    monthlyBudgetInr: '',
    targetUtilisationPct: '30',
    reminderDaysBefore: '3',
    salaryDayOfMonth: '',
  });

  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.get('/users/me');
        const d = res.data?.data;
        if (d) {
          setForm({
            fullName: d.fullName ?? '',
            phone: d.profile?.phone ?? '',
            city: d.profile?.city ?? '',
            state: d.profile?.state ?? '',
            preferredLanguage: d.preferredLanguage ?? 'en',
            monthlyIncomeInr: d.profile?.monthlyIncomeInr ? String(d.profile.monthlyIncomeInr) : '',
            monthlyBudgetInr: d.profile?.monthlyBudgetInr ? String(d.profile.monthlyBudgetInr) : '',
            targetUtilisationPct: String(d.profile?.targetUtilisationPct ?? 30),
            reminderDaysBefore: String(d.profile?.reminderDaysBefore ?? 3),
            salaryDayOfMonth: d.profile?.salaryDayOfMonth ? String(d.profile.salaryDayOfMonth) : '',
          });
        }
      } catch (err) {
        showToast(extractApiError(err), 'error');
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.patch('/users/me', {
        fullName: form.fullName,
        phone: form.phone || null,
        city: form.city || null,
        state: form.state || null,
        preferredLanguage: form.preferredLanguage,
        monthlyIncomeInr: form.monthlyIncomeInr ? Number(form.monthlyIncomeInr) : null,
        monthlyBudgetInr: form.monthlyBudgetInr ? Number(form.monthlyBudgetInr) : null,
        targetUtilisationPct: Number(form.targetUtilisationPct) || 30,
        reminderDaysBefore: Number(form.reminderDaysBefore) || 3,
        salaryDayOfMonth: form.salaryDayOfMonth ? Number(form.salaryDayOfMonth) : null,
      });
      await refreshUser();
      showToast('Profile and financial preferences updated.', 'success');
    } catch (err) {
      showToast(extractApiError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const deleteAccount = async () => {
    try {
      await api.delete('/users/me');
      await logout();
      showToast('Your account and uploaded reports have been deleted.', 'info');
      navigate('/');
    } catch (err) {
      showToast(extractApiError(err), 'error');
    }
  };

  if (loading) return <LoadingScreen />;

  return (
    <div className="stack-lg">
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Profile & Settings</h1>
          <p className="page-subtitle">Manage your personal details, monthly financial defaults, and reminder preferences.</p>
        </div>
      </div>

      <Card title="Financial Profile & Preferences">
        <form onSubmit={saveProfile} className="stack-md">
          <div className="form-grid">
            <div className="field-group">
              <label className="field-label">Full Name</label>
              <input className="input" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
            </div>
            <div className="field-group">
              <label className="field-label">Phone</label>
              <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div className="field-group">
              <label className="field-label">City</label>
              <input className="input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </div>
            <div className="field-group">
              <label className="field-label">State</label>
              <input className="input" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
            </div>
            <div className="field-group">
              <label className="field-label">Monthly Income (₹)</label>
              <input type="number" className="input num" value={form.monthlyIncomeInr} onChange={(e) => setForm({ ...form, monthlyIncomeInr: e.target.value })} />
            </div>
            <div className="field-group">
              <label className="field-label">Default Repayment Budget (₹)</label>
              <input type="number" className="input num" value={form.monthlyBudgetInr} onChange={(e) => setForm({ ...form, monthlyBudgetInr: e.target.value })} />
            </div>
            <div className="field-group">
              <label className="field-label">Target Utilisation Guideline (%)</label>
              <input type="number" min={5} max={80} className="input num" value={form.targetUtilisationPct} onChange={(e) => setForm({ ...form, targetUtilisationPct: e.target.value })} />
            </div>
            <div className="field-group">
              <label className="field-label">Salary Day of Month (1–31)</label>
              <input
                type="number"
                min={1}
                max={31}
                className="input num"
                placeholder="e.g. 1 or 30"
                value={form.salaryDayOfMonth}
                onChange={(e) => setForm({ ...form, salaryDayOfMonth: e.target.value })}
              />
              <span className="field-hint">Used by your Payday Split Checklist (clamps safely in Feb).</span>
            </div>
            <div className="field-group">
              <label className="field-label">Preferred Language</label>
              <SelectDropdown
                ariaLabel="Preferred language"
                value={form.preferredLanguage}
                onChange={(val) => setForm({ ...form, preferredLanguage: val as SupportedLanguage })}
                options={SUPPORTED_LANGUAGES.map((l) => ({ value: l, label: LANGUAGE_LABELS[l] }))}
              />
            </div>
          </div>
          <div>
            <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save Changes'}</Button>
          </div>
        </form>
      </Card>

      <Card title="Danger Zone" subtitle="Permanently remove your account, uploaded PDFs, reports, plans, and disputes">
        <AlertBanner tone="danger">
          Account deletion is permanent and cannot be undone. All stored PDF files in private object storage are removed immediately.
        </AlertBanner>
        <div style={{ marginTop: 14 }}>
          <Button variant="danger" onClick={() => setDeleteOpen(true)}>Delete my account</Button>
        </div>
      </Card>

      <Modal open={deleteOpen} title="Confirm permanent account deletion" onClose={() => setDeleteOpen(false)}>
        <p style={{ fontSize: 13.5, color: 'var(--color-text-secondary)', marginBottom: 18 }}>
          Are you sure you want to permanently delete your ScoreSaathi account and all credit reports?
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button variant="secondary" onClick={() => setDeleteOpen(false)}>Cancel</Button>
          <Button variant="danger" onClick={deleteAccount}>Yes, delete permanently</Button>
        </div>
      </Modal>
    </div>
  );
};
