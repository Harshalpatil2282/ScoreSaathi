import type { ParsedReportPayload } from '@scoresaathi/shared';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

export async function invokePdfParser(
  pdfBuffer: Buffer,
  filename: string,
): Promise<ParsedReportPayload & { needsManualEntry?: boolean; pageCount?: number }> {
  const endpoint = `${env.PDF_PARSER_URL.replace(/\/+$/, '')}/v1/parse-report`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), env.PDF_PARSER_TIMEOUT_MS);

  try {
    const formData = new FormData();
    const blob = new Blob([new Uint8Array(pdfBuffer)], { type: 'application/pdf' });
    formData.append('file', blob, filename.endsWith('.pdf') ? filename : `${filename}.pdf`);

    const headers: Record<string, string> = {};
    if (env.PDF_PARSER_SERVICE_TOKEN) {
      headers['X-Service-Token'] = env.PDF_PARSER_SERVICE_TOKEN;
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: formData,
      signal: controller.signal,
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      logger.warn('PDF parser service returned non-OK status', { status: res.status, body: text.slice(0, 200) });
      throw new Error(`Parser responded with status ${res.status}`);
    }

    const data = (await res.json()) as ParsedReportPayload & { needsManualEntry?: boolean; pageCount?: number };
    return data;
  } catch (err) {
    logger.warn('PDF parser service unavailable; returning safe manual-entry fallback', {
      error: err instanceof Error ? err.message : 'Unknown error',
    });
    return {
      bureauName: 'OTHER',
      bureauLabel: null,
      reportDate: null,
      reportedScore: null,
      scoreRangeMin: 300,
      scoreRangeMax: 900,
      isSynthetic: false,
      consumerName: null,
      maskedPan: null,
      extractionMethod: 'fallback',
      parserUsed: 'parser_unavailable_fallback',
      confidenceScore: 0,
      warnings: [
        'Automated PDF parsing service is temporarily unavailable or timed out.',
        'ScoreSaathi never fabricates financial figures. Please enter or verify your report details manually below.',
      ],
      accounts: [],
      enquiries: [],
      needsManualEntry: true,
    };
  } finally {
    clearTimeout(timeout);
  }
}
