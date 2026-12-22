import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema } from '@scoresaathi/shared';
import type { z } from 'zod';
import { AlertBanner, BrandLogo, Button } from '../components/ui';
import { ThemeToggleButton } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { extractApiError } from '../services/api';

type LoginForm = z.infer<typeof loginSchema>;

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginForm) => {
    setServerError(null);
    try {
      await login(values.email, values.password);
      navigate('/dashboard');
    } catch (err) {
      setServerError(extractApiError(err, 'Invalid email or password.'));
    }
  };

  const fillDemo = () => {
    setValue('email', 'demo@scoresaathi.in');
    setValue('password', 'DemoPass@123');
  };

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 20, background: 'var(--color-bg-app)' }}>
      <div style={{ width: '100%', maxWidth: 430, background: 'var(--color-bg-surface)', border: '1px solid var(--color-border)', borderRadius: 18, padding: 32, boxShadow: 'var(--shadow-md)' }}>
        <div style={{ marginBottom: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Link to="/"><BrandLogo /></Link>
          <ThemeToggleButton compact />
        </div>

        <h1 style={{ fontSize: 23, fontWeight: 800 }}>Sign in to your account</h1>
        <p style={{ fontSize: 13.5, color: 'var(--color-text-secondary)', marginTop: 6, marginBottom: 22 }}>
          Continue your Plan → Act → Verify credit journey.
        </p>

        {serverError && (
          <div style={{ marginBottom: 16 }}>
            <AlertBanner tone="danger">{serverError}</AlertBanner>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="stack-md" noValidate>
          <div className="field-group">
            <label className="field-label" htmlFor="login-email">Email address</label>
            <input id="login-email" type="email" className="input" autoComplete="email" {...register('email')} />
            {errors.email && <span className="field-error">{errors.email.message}</span>}
          </div>

          <div className="field-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label className="field-label" htmlFor="login-password">Password</label>
              <Link to="/forgot-password" style={{ fontSize: 12.5, color: 'var(--color-navy-700)', fontWeight: 600 }}>
                Forgot password?
              </Link>
            </div>
            <input id="login-password" type="password" className="input" autoComplete="current-password" {...register('password')} />
            {errors.password && <span className="field-error">{errors.password.message}</span>}
          </div>

          <Button type="submit" disabled={isSubmitting} style={{ width: '100%' }}>
            {isSubmitting ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>

        <div style={{ marginTop: 18, padding: '12px 14px', borderRadius: 10, background: 'var(--color-bg-subtle)', border: '1px solid var(--color-border)', fontSize: 12.5 }}>
          <div style={{ fontWeight: 600, marginBottom: 4 }}>Synthetic Demo Account</div>
          <div style={{ color: 'var(--color-text-secondary)', marginBottom: 8 }}>
            Email: <code>demo@scoresaathi.in</code> • Pass: <code>DemoPass@123</code>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={fillDemo}>
            Fill demo credentials
          </Button>
        </div>

        <p style={{ textAlign: 'center', fontSize: 13, color: 'var(--color-text-secondary)', marginTop: 20 }}>
          New to ScoreSaathi?{' '}
          <Link to="/register" style={{ color: 'var(--color-link)', fontWeight: 700 }}>
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
};
