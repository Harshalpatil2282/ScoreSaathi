import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { forgotPasswordSchema, resetPasswordSchema } from '@scoresaathi/shared';
import type { z } from 'zod';
import { AlertBanner, BrandLogo, Button } from '../components/ui';
import { ThemeToggleButton } from '../context/ThemeContext';
import { api, extractApiError } from '../services/api';

type ForgotForm = z.infer<typeof forgotPasswordSchema>;
type ResetForm = z.infer<typeof resetPasswordSchema>;

export const ForgotPasswordPage: React.FC = () => {
  const [step, setStep] = useState<'request' | 'reset' | 'done'>('request');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [devToken, setDevToken] = useState<string | null>(null);

  const reqForm = useForm<ForgotForm>({ resolver: zodResolver(forgotPasswordSchema) });
  const resetForm = useForm<ResetForm>({ resolver: zodResolver(resetPasswordSchema) });

  const submitRequest = async (values: ForgotForm) => {
    setError(null);
    setMessage(null);
    try {
      const res = await api.post('/auth/forgot-password', values);
      setMessage(res.data?.message ?? 'Reset instructions prepared.');
      if (res.data?.data?.devResetToken) {
        setDevToken(res.data.data.devResetToken);
        resetForm.setValue('token', res.data.data.devResetToken);
      }
      setStep('reset');
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const submitReset = async (values: ResetForm) => {
    setError(null);
    try {
      const res = await api.post('/auth/reset-password', values);
      setMessage(res.data?.message ?? 'Password reset complete.');
      setStep('done');
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 20, background: 'var(--color-bg-app)' }}>
      <div style={{ width: '100%', maxWidth: 440, background: 'var(--color-bg-surface)', border: '1px solid var(--color-border)', borderRadius: 18, padding: 32, boxShadow: 'var(--shadow-md)' }}>
        <div style={{ marginBottom: 22, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Link to="/"><BrandLogo /></Link>
          <ThemeToggleButton compact />
        </div>

        <h1 style={{ fontSize: 22, fontWeight: 800 }}>Reset your password</h1>
        <p style={{ fontSize: 13.5, color: 'var(--color-text-secondary)', marginTop: 6, marginBottom: 20 }}>
          {step === 'request'
            ? 'Enter your email address to generate a time-limited reset token.'
            : step === 'reset'
              ? 'Paste your reset token and choose a strong new password.'
              : 'Your password has been updated securely.'}
        </p>

        {error && <div style={{ marginBottom: 14 }}><AlertBanner tone="danger">{error}</AlertBanner></div>}
        {message && <div style={{ marginBottom: 14 }}><AlertBanner tone="success">{message}</AlertBanner></div>}

        {step === 'request' && (
          <form onSubmit={reqForm.handleSubmit(submitRequest)} className="stack-md">
            <div className="field-group">
              <label className="field-label" htmlFor="fp-email">Email address</label>
              <input id="fp-email" type="email" className="input" {...reqForm.register('email')} />
              {reqForm.formState.errors.email && (
                <span className="field-error">{reqForm.formState.errors.email.message}</span>
              )}
            </div>
            <Button type="submit" disabled={reqForm.formState.isSubmitting} style={{ width: '100%' }}>
              {reqForm.formState.isSubmitting ? 'Preparing…' : 'Send reset instructions'}
            </Button>
          </form>
        )}

        {step === 'reset' && (
          <form onSubmit={resetForm.handleSubmit(submitReset)} className="stack-md">
            {devToken && (
              <AlertBanner tone="info" title="Dev mode reset token">
                SMTP is not configured, so the token was pre-filled for testing.
              </AlertBanner>
            )}
            <div className="field-group">
              <label className="field-label" htmlFor="rp-token">Reset token</label>
              <input id="rp-token" type="text" className="input" {...resetForm.register('token')} />
              {resetForm.formState.errors.token && (
                <span className="field-error">{resetForm.formState.errors.token.message}</span>
              )}
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="rp-pass">New password</label>
              <input id="rp-pass" type="password" className="input" {...resetForm.register('newPassword')} />
              {resetForm.formState.errors.newPassword && (
                <span className="field-error">{resetForm.formState.errors.newPassword.message}</span>
              )}
            </div>
            <Button type="submit" disabled={resetForm.formState.isSubmitting} style={{ width: '100%' }}>
              {resetForm.formState.isSubmitting ? 'Updating…' : 'Update password'}
            </Button>
          </form>
        )}

        {step === 'done' && (
          <Link to="/login">
            <Button style={{ width: '100%' }}>Return to sign in</Button>
          </Link>
        )}

        <p style={{ textAlign: 'center', fontSize: 13, marginTop: 18 }}>
          <Link to="/login" style={{ color: 'var(--color-navy-700)', fontWeight: 600 }}>
            Back to sign in
          </Link>
        </p>
      </div>
    </div>
  );
};
