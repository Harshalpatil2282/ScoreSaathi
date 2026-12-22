import { SCORE_CATEGORIES } from '@scoresaathi/shared';

export function formatInr(value: number | null | undefined, compact = false): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  if (compact && Math.abs(value) >= 100000) {
    return `₹${(value / 100000).toFixed(2)} L`;
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value);
}

export function formatPct(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${value.toFixed(1)}%`;
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getScoreCategory(score: number | null | undefined) {
  if (score === null || score === undefined) {
    return { label: 'Unreported', tone: 'neutral' as const, note: 'No credit score reported in this document.' };
  }
  const band = SCORE_CATEGORIES.find((b) => score >= b.min && score <= b.max);
  if (!band) {
    return { label: 'Unclassified', tone: 'neutral' as const, note: 'Score falls outside standard 300–900 range.' };
  }
  const tone = band.colorToken === 'positive' ? 'success' : band.colorToken === 'warning' ? 'warning' : 'danger';
  return { label: band.label, tone: tone as 'success' | 'warning' | 'danger', note: band.note };
}

export function humanizeEnum(val: string | null | undefined): string {
  if (!val) return '—';
  return val
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function getVerificationTone(status: string): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  switch (status) {
    case 'VERIFIED':
      return 'success';
    case 'PARTIALLY_VERIFIED':
      return 'warning';
    case 'NOT_YET_REFLECTED':
      return 'danger';
    case 'REQUIRES_MANUAL_REVIEW':
      return 'warning';
    default:
      return 'neutral';
  }
}

export function getPriorityTone(priority: string): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  switch (priority) {
    case 'CRITICAL':
      return 'danger';
    case 'HIGH':
      return 'warning';
    case 'MEDIUM':
      return 'info';
    default:
      return 'neutral';
  }
}

export function getAccountStatusTone(status: string): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  switch (status) {
    case 'ACTIVE':
      return 'success';
    case 'CLOSED':
      return 'neutral';
    case 'OVERDUE':
    case 'WRITTEN_OFF':
      return 'danger';
    case 'SETTLED':
    case 'RESTRUCTURED':
      return 'warning';
    default:
      return 'info';
  }
}
