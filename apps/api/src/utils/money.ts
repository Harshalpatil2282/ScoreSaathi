/**
 * Exact INR monetary helpers using integer paise to prevent IEEE-754 floating-point drift.
 */
export function toPaise(amount: number | string | null | undefined): number {
  if (amount === null || amount === undefined) return 0;
  const parsed = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(parsed)) return 0;
  return Math.round(parsed * 100);
}

export function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

export function roundMoney(amount: number): number {
  return fromPaise(toPaise(amount));
}

export function roundPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function calcUtilisationPct(balance: number, creditLimit: number | null | undefined): number | null {
  if (creditLimit === null || creditLimit === undefined) return null;
  const limitPaise = toPaise(creditLimit);
  if (limitPaise <= 0) return null;
  const balPaise = Math.max(0, toPaise(balance));
  return roundPercent((balPaise / limitPaise) * 100);
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(roundMoney(amount));
}

export function decimalToNumber(value: unknown): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'string') {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }
  if (typeof value === 'object' && value !== null && 'toString' in value) {
    const n = Number(String(value));
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

export function decimalToNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  return decimalToNumber(value);
}
