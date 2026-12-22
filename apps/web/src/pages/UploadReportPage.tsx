import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, FileText, PenLine, ShieldCheck, UploadCloud } from 'lucide-react';
import { AlertBanner, Button, Card } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { api, extractApiError } from '../services/api';

export const UploadReportPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validateAndSetFile = (candidate: File | null) => {
    setError(null);
    if (!candidate) return;
    if (!candidate.name.toLowerCase().endsWith('.pdf') && candidate.type !== 'application/pdf') {
      setError('Please select a valid PDF (.pdf) file.');
      return;
    }
    if (candidate.size > 10 * 1024 * 1024) {
      setError('File exceeds the 10 MB upload limit.');
      return;
    }
    setFile(candidate);
  };

  const handleUploadAndProcess = async () => {
    if (!file) {
      setError('Please choose a PDF file first.');
      return;
    }
    setError(null);
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const createRes = await api.post('/reports', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const reportId = createRes.data?.data?.id as string;
      await api.post(`/reports/${reportId}/process`);
      showToast('Report uploaded and processed. Please review extracted values.', 'success');
      navigate(`/reports/review?reportId=${reportId}`);
    } catch (err) {
      setError(extractApiError(err, 'Failed to upload or process the report.'));
    } finally {
      setUploading(false);
    }
  };

  const handleManualEntry = async () => {
    setError(null);
    setUploading(true);
    try {
      const createRes = await api.post('/reports', { manualMode: true });
      const reportId = createRes.data?.data?.id as string;
      showToast('Manual report draft created.', 'info');
      navigate(`/reports/review?reportId=${reportId}`);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="stack-lg">
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Upload Credit Report</h1>
          <p className="page-subtitle">
            Upload a text-based PDF credit report for private extraction, or enter your account details manually.
          </p>
        </div>
      </div>

      {error && <AlertBanner tone="danger">{error}</AlertBanner>}

      <div className="grid-2">
        <Card title="Upload PDF Report" subtitle="Max 10 MB • Text-based PDF • Stored privately">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              validateAndSetFile(e.dataTransfer.files?.[0] ?? null);
            }}
            style={{
              border: `2px dashed ${isDragging ? 'var(--color-teal-600)' : 'var(--color-border-strong)'}`,
              background: isDragging ? 'var(--color-teal-50)' : 'var(--color-bg-app)',
              borderRadius: 14,
              padding: '38px 24px',
              textAlign: 'center',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            <UploadCloud size={34} color="var(--color-link)" style={{ marginBottom: 12 }} />
            <div style={{ fontWeight: 700, fontSize: 15 }}>
              {file ? file.name : 'Drag & drop your credit report PDF here'}
            </div>
            <p style={{ fontSize: 12.5, color: 'var(--color-text-muted)', marginTop: 6, marginBottom: 16 }}>
              {file
                ? `${(file.size / 1024).toFixed(1)} KB • Ready to extract`
                : 'Supports modular text-based layouts. Scanned PDFs automatically fall back to manual entry.'}
            </p>
            <label style={{ display: 'inline-block' }}>
              <input
                type="file"
                accept="application/pdf,.pdf"
                className="sr-only"
                onChange={(e) => validateAndSetFile(e.target.files?.[0] ?? null)}
              />
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '8px 16px',
                  borderRadius: 9,
                  background: 'var(--color-bg-surface)',
                  color: 'var(--color-text-primary)',
                  border: '1px solid var(--color-border-strong)',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <FileText size={15} /> Browse PDF file
              </span>
            </label>
          </div>

          <div style={{ marginTop: 18, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Button onClick={handleUploadAndProcess} disabled={!file || uploading}>
              {uploading ? 'Uploading & Extracting…' : 'Upload & Extract'}
            </Button>
            <Button variant="secondary" onClick={handleManualEntry} disabled={uploading}>
              <PenLine size={15} /> Enter manually instead
            </Button>
          </div>
        </Card>

        <div className="stack-md">
          <Card title="Try with Synthetic Demo PDFs" subtitle="Clearly labelled fictional reports to test extraction & comparison">
            <div className="stack-sm">
              <a
                href="/sample-reports/synthetic-demo-report-oct-2026.pdf"
                download
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '12px 14px',
                  borderRadius: 10,
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-bg-app)',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13.5 }}>Synthetic Report — Oct 2026</div>
                  <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Score 684 • High utilisation + ₹4,500 overdue</div>
                </div>
                <Download size={16} color="var(--color-link)" />
              </a>

              <a
                href="/sample-reports/synthetic-demo-report-dec-2026.pdf"
                download
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '12px 14px',
                  borderRadius: 10,
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-bg-app)',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13.5 }}>Synthetic Report — Dec 2026</div>
                  <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Score 718 • Overdue cleared, lower utilisation</div>
                </div>
                <Download size={16} color="var(--color-link)" />
              </a>
            </div>
          </Card>

          <AlertBanner tone="info" title="Security & Privacy Notice">
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <ShieldCheck size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                PDFs are stored outside PostgreSQL in private object storage and parsed through our authenticated internal service. ScoreSaathi never asks for bureau passwords or OTPs and never sends raw PDFs to ScoreSaathi AI.
              </span>
            </div>
          </AlertBanner>
        </div>
      </div>
    </div>
  );
};
