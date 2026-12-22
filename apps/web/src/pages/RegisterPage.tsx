import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { LANGUAGE_LABELS, registerSchema, SUPPORTED_LANGUAGES } from '@scoresaathi/shared';
import type { z } from 'zod';
import { AlertBanner, BrandLogo, Button } from '../components/ui';
import { SelectDropdown } from '../components/SelectDropdown';
import { ThemeToggleButton } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { extractApiError } from '../services/api';

type RegisterForm = z.infer<typeof registerSchema>;

export const RegisterPage: React.FC = () => {
  const { register: registerAccount } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      preferredLanguage: 'en',
      acceptAiConsent: true,
    },
  });

  const onSubmit = async (values: RegisterForm) => {
    setServerError(null);
    try {
      await registerAccount(values);
      navigate('/dashboard');
    } catch (err) {
      setServerError(extractApiError(err, 'Registration failed.'));
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 20, background: 'var(--color-bg-app)' }}>
      <div style={{ width: '100%', maxWidth: 460, background: 'var(--color-bg-surface)', border: '1px solid var(--color-border)', borderRadius: 18, padding: 32, boxShadow: 'var(--shadow-md)' }}>
        <div style={{ marginBottom: 22, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Link to="/"><BrandLogo /></Link>
          <ThemeToggleButton compact />
        </div>

        <h1 style={{ fontSize: 23, fontWeight: 800 }}>Create your account</h1>
        <p style={{ fontSize: 13.5, color: 'var(--color-text-secondary)', marginTop: 6, marginBottom: 20 }}>
          Start with private report analysis and budget-based repayment planning.
        </p>

        {serverError && (
          <div style={{ marginBottom: 16 }}>
            <AlertBanner tone="danger">{serverError}</AlertBanner>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="stack-md" noValidate>
          <div className="field-group">
            <label className="field-label" htmlFor="reg-name">Full name</label>
            <input id="reg-name" type="text" className="input" autoComplete="name" {...register('fullName')} />
            {errors.fullName && <span className="field-error">{errors.fullName.message}</span>}
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="reg-email">Email address</label>
            <input id="reg-email" type="email" className="input" autoComplete="email" {...register('email')} />
            {errors.email && <span className="field-error">{errors.email.message}</span>}
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="reg-password">Password</label>
            <input id="reg-password" type="password" className="input" autoComplete="new-password" {...register('password')} />
            <span className="field-hint">Min 8 chars with uppercase, lowercase, and a number.</span>
            {errors.password && <span className="field-error">{errors.password.message}</span>}
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="reg-lang">Preferred language</label>
            <Controller
              control={control}
              name="preferredLanguage"
              render={({ field }) => (
                <SelectDropdown
                  id="reg-lang"
                  ariaLabel="Preferred language"
                  value={field.value}
                  onChange={field.onChange}
                  options={SUPPORTED_LANGUAGES.map((lang) => ({
                    value: lang,
                    label: LANGUAGE_LABELS[lang],
                  }))}
                />
              )}
            />
          </div>

          <div className="stack-sm" style={{ paddingTop: 4 }}>
            <label style={{ display: 'flex', gap: 9, alignItems: 'flex-start', fontSize: 12.5, color: 'var(--color-text-secondary)', cursor: 'pointer' }}>
              <input type="checkbox" {...register('acceptPrivacyConsent')} style={{ marginTop: 2 }} />
              <span>
                I consent to ScoreSaathi storing and processing my uploaded credit report data privately to generate deterministic analysis and repayment plans.
              </span>
            </label>
            {errors.acceptPrivacyConsent && (
              <span className="field-error">{errors.acceptPrivacyConsent.message}</span>
            )}

            <label style={{ display: 'flex', gap: 9, alignItems: 'flex-start', fontSize: 12.5, color: 'var(--color-text-secondary)', cursor: 'pointer' }}>
              <input type="checkbox" {...register('acceptAiConsent')} style={{ marginTop: 2 }} />
              <span>
                Allow de-identified summaries (never PAN, OTPs, or raw PDFs) to be explained by ScoreSaathi AI Coach.
              </span>
            </label>
          </div>

          <Button type="submit" disabled={isSubmitting} style={{ width: '100%' }}>
            {isSubmitting ? 'Creating account…' : 'Create account'}
          </Button>
        </form>

        <p style={{ textAlign: 'center', fontSize: 13, color: 'var(--color-text-secondary)', marginTop: 20 }}>
          Already have an account?{' '}
          <Link to="/login" style={{ color: 'var(--color-link)', fontWeight: 700 }}>
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
};
