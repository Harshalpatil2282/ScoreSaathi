import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

type ToastTone = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
}

interface ToastContextValue {
  showToast: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback((message: string, tone: ToastTone = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, tone, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        style={{
          position: 'fixed',
          bottom: 20,
          right: 20,
          zIndex: 1000,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          maxWidth: 380,
        }}
      >
        {toasts.map((t) => {
          const palette =
            t.tone === 'success'
              ? { bg: 'var(--color-success-bg)', border: 'var(--color-success-border)', color: 'var(--color-success-text)', icon: <CheckCircle2 size={18} /> }
              : t.tone === 'error'
                ? { bg: 'var(--color-danger-bg)', border: 'var(--color-danger-border)', color: 'var(--color-danger-text)', icon: <AlertTriangle size={18} /> }
                : { bg: 'var(--color-info-bg)', border: 'var(--color-info-border)', color: 'var(--color-info-text)', icon: <Info size={18} /> };
          return (
            <div
              key={t.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '12px 14px',
                background: palette.bg,
                border: `1px solid ${palette.border}`,
                color: palette.color,
                borderRadius: 10,
                boxShadow: '0 8px 20px rgba(15, 23, 42, 0.08)',
                fontSize: 13.5,
                fontWeight: 500,
              }}
            >
              {palette.icon}
              <span style={{ flex: 1 }}>{t.message}</span>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                style={{ background: 'none', border: 'none', color: palette.color, cursor: 'pointer', padding: 2 }}
              >
                <X size={15} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
