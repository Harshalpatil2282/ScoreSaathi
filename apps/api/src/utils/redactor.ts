/**
 * De-identification and prompt-injection safety helpers.
 * Ensures PANs, OTPs, passwords, and full account numbers are never sent to Gemini.
 */
export function redactSensitiveText(input: string): string {
  return input
    // Indian PAN format: 5 letters, 4 digits, 1 letter
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/gi, '[REDACTED_PAN]')
    // 12-16 digit card / Aadhaar-like sequences
    .replace(/\b\d{4}[\s\-]?\d{4}[\s\-]?\d{4}(?:[\s\-]?\d{4})?\b/g, '[REDACTED_NUMBER]')
    // OTP references
    .replace(/\b(otp|pin|cvv|password)\s*(?:is|:|=)?\s*\S+/gi, '$1: [REDACTED]')
    // Email addresses
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[REDACTED_EMAIL]')
    // Phone numbers (Indian 10-digit)
    .replace(/(?:\+91[\s\-]?)?[6-9]\d{9}\b/g, '[REDACTED_PHONE]');
}

export function maskAccountForAi(lenderName: string, accountType: string, index: number): string {
  const safeLender = redactSensitiveText(lenderName).slice(0, 40);
  return `${safeLender} (${accountType.replace(/_/g, ' ')} #${index + 1})`;
}
