import React from 'react';
import { AlertTriangle, CheckCircle2, Info, ShieldAlert, X } from 'lucide-react';
import styles from './ui.module.css';

export const BrandLogo: React.FC<{ light?: boolean }> = ({ light = false }) => (
  <span className={styles.brandMark} style={light ? { color: '#FFFFFF' } : undefined}>
    <span className={styles.brandBadge} style={light ? { background: 'rgba(255,255,255,0.14)' } : undefined}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M4 17C4 12.0294 8.02944 8 13 8H19" stroke="#2DD4BF" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M15.5 4.5L19.5 8L15.5 11.5" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="7" cy="17" r="2.2" fill="#FFFFFF" />
      </svg>
    </span>
    <span>ScoreSaathi</span>
  </span>
);

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'teal' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...rest
}) => {
  const vClass =
    variant === 'teal'
      ? styles.btnTeal
      : variant === 'secondary'
        ? styles.btnSecondary
        : variant === 'ghost'
          ? styles.btnGhost
          : variant === 'danger'
            ? styles.btnDanger
            : styles.btnPrimary;
  const sClass = size === 'sm' ? styles.btnSm : size === 'lg' ? styles.btnLg : '';
  return (
    <button className={`${styles.btn} ${vClass} ${sClass} ${className}`} {...rest}>
      {children}
    </button>
  );
};

export const Card: React.FC<{
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}> = ({ title, subtitle, action, children, className = '', style }) => (
  <section className={`${styles.card} ${className}`} style={style}>
    {(title || action) && (
      <div className={styles.cardHeader}>
        <div>
          {title && <h3 className={styles.cardTitle}>{title}</h3>}
          {subtitle && <p className={styles.cardSubtitle}>{subtitle}</p>}
        </div>
        {action && <div>{action}</div>}
      </div>
    )}
    {children}
  </section>
);

export const StatCard: React.FC<{
  label: string;
  value: string;
  meta?: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
}> = ({ label, value, meta, icon, badge }) => (
  <div className={styles.statCard}>
    <div className={styles.statTop}>
      <span className={styles.statLabel}>{label}</span>
      {icon && <span className={styles.statIcon}>{icon}</span>}
    </div>
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
      <span className={styles.statValue}>{value}</span>
      {badge}
    </div>
    {meta && <span className={styles.statMeta}>{meta}</span>}
  </div>
);

export const Badge: React.FC<{
  tone?: 'success' | 'warning' | 'danger' | 'info' | 'neutral';
  children: React.ReactNode;
}> = ({ tone = 'neutral', children }) => {
  const cls =
    tone === 'success'
      ? styles.badgeSuccess
      : tone === 'warning'
        ? styles.badgeWarning
        : tone === 'danger'
          ? styles.badgeDanger
          : tone === 'info'
            ? styles.badgeInfo
            : styles.badgeNeutral;
  return <span className={`${styles.badge} ${cls}`}>{children}</span>;
};

export const AlertBanner: React.FC<{
  tone?: 'info' | 'warning' | 'danger' | 'success';
  title?: string;
  children: React.ReactNode;
}> = ({ tone = 'info', title, children }) => {
  const cls =
    tone === 'warning'
      ? styles.alertWarning
      : tone === 'danger'
        ? styles.alertDanger
        : tone === 'success'
          ? styles.alertSuccess
          : styles.alertInfo;
  const Icon =
    tone === 'warning'
      ? AlertTriangle
      : tone === 'danger'
        ? ShieldAlert
        : tone === 'success'
          ? CheckCircle2
          : Info;
  return (
    <div className={`${styles.alert} ${cls}`} role={tone === 'danger' ? 'alert' : 'status'}>
      <Icon size={18} style={{ flexShrink: 0, marginTop: 1 }} />
      <div>
        {title && <div className={styles.alertTitle} style={{ fontWeight: 700, marginBottom: 2 }}>{title}</div>}
        <div>{children}</div>
      </div>
    </div>
  );
};

export const ProgressBar: React.FC<{
  valuePct: number;
  tone?: 'teal' | 'navy' | 'amber' | 'danger';
  height?: number;
}> = ({ valuePct, tone = 'teal', height = 8 }) => {
  const clamped = Math.max(0, Math.min(100, valuePct));
  const bg =
    tone === 'danger'
      ? 'var(--color-danger-main)'
      : tone === 'amber'
        ? 'var(--color-warning-main)'
        : tone === 'navy'
          ? 'var(--color-link)'
          : 'var(--color-teal-500)';
  return (
    <div className={styles.progressTrack} style={{ height }}>
      <div className={styles.progressFill} style={{ width: `${clamped}%`, background: bg }} />
    </div>
  );
};

export const ScoreGauge: React.FC<{
  score: number | null;
  reportDate?: string | null;
  isSynthetic?: boolean;
}> = ({ score, reportDate, isSynthetic }) => {
  const clamped = score !== null ? Math.max(300, Math.min(900, score)) : 300;
  const ratio = score !== null ? (clamped - 300) / 600 : 0;
  const radius = 66;
  const circumference = Math.PI * radius;
  const dashOffset = circumference * (1 - ratio);
  const strokeColor =
    score === null
      ? 'var(--color-border-strong)'
      : score >= 720
        ? 'var(--color-teal-500)'
        : score >= 650
          ? 'var(--color-warning-main)'
          : 'var(--color-danger-main)';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
      <svg width="176" height="106" viewBox="0 0 176 106" aria-label={`Reported score ${score ?? 'unavailable'}`}>
        <path
          d="M 22 92 A 66 66 0 0 1 154 92"
          fill="none"
          stroke="var(--color-bg-muted)"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <path
          d="M 22 92 A 66 66 0 0 1 154 92"
          fill="none"
          stroke={strokeColor}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 0.5s ease' }}
        />
        <text x="88" y="75" textAnchor="middle" fontSize="34" fontWeight="800" fill="var(--color-text-primary)" fontFamily="Plus Jakarta Sans, Inter, sans-serif">
          {score ?? '—'}
        </text>
        <text x="88" y="94" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="var(--color-text-muted)">
          300 – 900 Scale
        </text>
      </svg>
      <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 2 }}>
        {reportDate ? `As reported on ${reportDate}` : 'No reporting date recorded'}
      </div>
      {isSynthetic && (
        <div style={{ marginTop: 6 }}>
          <Badge tone="warning">Synthetic Demo Report</Badge>
        </div>
      )}
    </div>
  );
};

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className={styles.emptyState}>
    <div className={styles.emptyIcon}>{icon}</div>
    <h3 style={{ fontSize: 16, fontWeight: 700 }}>{title}</h3>
    <p style={{ color: 'var(--color-text-secondary)', maxWidth: 420, fontSize: 13.5 }}>{description}</p>
    {action && <div style={{ marginTop: 8 }}>{action}</div>}
  </div>
);

export const LoadingScreen: React.FC<{ label?: string }> = ({ label = 'Loading your credit workspace…' }) => (
  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, padding: '64px 24px', color: 'var(--color-text-secondary)' }}>
    <div className={styles.spinner} />
    <span style={{ fontSize: 13.5 }}>{label}</span>
  </div>
);

export const Modal: React.FC<{
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ open, title, onClose, children }) => {
  if (!open) return null;
  return (
    <div className={styles.modalOverlay} role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className={styles.modalBox} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <h3 style={{ fontSize: 17, fontWeight: 700 }}>{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-muted)', padding: 4 }}
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};
