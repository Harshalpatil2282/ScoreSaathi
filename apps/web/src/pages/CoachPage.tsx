import React, { useState } from 'react';
import { Send, ShieldCheck, Sparkles } from 'lucide-react';
import {
  LANGUAGE_LABELS,
  MANDATORY_DISCLAIMERS,
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from '@scoresaathi/shared';
import { AlertBanner, Badge, Button, Card } from '../components/ui';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { SelectDropdown } from '../components/SelectDropdown';
import { useAuth } from '../context/AuthContext';
import { api, extractApiError } from '../services/api';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  provider?: string;
}

const QUICK_PROMPTS: Record<SupportedLanguage, string[]> = {
  en: [
    'Why is my credit utilisation high?',
    'Explain my payment plan step by step.',
    'What is the difference between outstanding balance and minimum due?',
    'What does a written-off account mean?',
    'Why do late payments affect my credit profile?',
  ],
  hi: [
    'मेरा क्रेडिट यूटिलाइजेशन क्यों ज़्यादा है?',
    'मेरा पेमेंट प्लान आसान हिन्दी में समझाइए।',
    'न्यूनतम देय और कुल बकाया राशि में क्या अंतर है?',
  ],
  mr: [
    'माझा पेमेंट प्लॅन सोप्या मराठीत समजावून सांगा.',
    'क्रेडिट युटिलायझेशन म्हणजे काय?',
    'किमान देय आणि एकूण बाकी रक्कम यात काय फरक आहे?',
  ],
};

export const CoachPage: React.FC = () => {
  const { user } = useAuth();
  const [language, setLanguage] = useState<SupportedLanguage>(user?.preferredLanguage || 'en');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      content:
        'Hello! I am your ScoreSaathi AI Credit Coach. Ask me to explain your report observations, your deterministic payment plan, or any Indian credit-report term in English, हिन्दी, or मराठी.',
      provider: 'system',
    },
  ]);

  const sendMessage = async (textOverride?: string) => {
    const content = (textOverride ?? input).trim();
    if (!content || sending) return;

    setError(null);
    const updatedHistory: ChatMessage[] = [...messages, { role: 'user', content }];
    setMessages(updatedHistory);
    setInput('');
    setSending(true);

    try {
      const res = await api.post('/ai/chat', {
        message: content,
        language,
        conversationHistory: updatedHistory
          .filter((m) => m.provider !== 'system')
          .slice(-6)
          .map((m) => ({ role: m.role, content: m.content })),
      });
      const data = res.data?.data;
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: data?.text ?? 'No explanation returned.',
          provider: data?.provider,
        },
      ]);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="stack-lg">
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">AI Credit Coach</h1>
          <p className="page-subtitle">
            Powered by server-side ScoreSaathi AI using de-identified financial summaries only.
          </p>
        </div>
        <SelectDropdown
          ariaLabel="Response language"
          width={210}
          value={language}
          onChange={(val) => setLanguage(val as SupportedLanguage)}
          options={SUPPORTED_LANGUAGES.map((l) => ({
            value: l,
            label: LANGUAGE_LABELS[l],
          }))}
        />
      </div>

      <AlertBanner tone="info" title="AI Privacy & Limitations">
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
          <ShieldCheck size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{MANDATORY_DISCLAIMERS.AI}</span>
        </div>
      </AlertBanner>

      {error && <AlertBanner tone="danger">{error}</AlertBanner>}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {QUICK_PROMPTS[language].map((q) => (
          <Button key={q} variant="secondary" size="sm" onClick={() => void sendMessage(q)} disabled={sending}>
            <Sparkles size={13} /> {q}
          </Button>
        ))}
      </div>

      <Card>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minHeight: 340, maxHeight: 500, overflowY: 'auto', paddingRight: 4, marginBottom: 16 }}>
          {messages.map((m, idx) => (
            <div
              key={idx}
              style={{
                alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                maxWidth: '82%',
                padding: '12px 15px',
                borderRadius: 14,
                background: m.role === 'user' ? 'var(--color-accent)' : 'var(--color-bg-app)',
                color: m.role === 'user' ? 'var(--color-accent-text)' : 'var(--color-text-primary)',
                border: m.role === 'user' ? '1px solid var(--color-border-strong)' : '1px solid var(--color-border)',
                whiteSpace: m.role === 'user' ? 'pre-wrap' : 'normal',
                lineHeight: 1.55,
                fontSize: 13.5,
              }}
            >
              {m.role === 'assistant' ? (
                <MarkdownRenderer content={m.content} />
              ) : (
                m.content
              )}
              {m.provider === 'fallback_educational' && (
                <div style={{ marginTop: 8 }}>
                  <Badge tone="warning">Educational Fallback Mode</Badge>
                </div>
              )}
              {m.provider === 'scoresaathi_ai' && (
                <div style={{ marginTop: 8 }}>
                  <Badge tone="success">ScoreSaathi AI</Badge>
                </div>
              )}
            </div>
          ))}
          {sending && (
            <div style={{ fontSize: 12.5, color: 'var(--color-text-muted)' }}>
              Preparing plain-language explanation…
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          style={{ display: 'flex', gap: 10 }}
        >
          <input
            className="input"
            placeholder="Ask a question about your credit report, plan, or financial term…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={sending}
          />
          <Button type="submit" disabled={sending || !input.trim()}>
            <Send size={15} /> Send
          </Button>
        </form>
      </Card>
    </div>
  );
};
