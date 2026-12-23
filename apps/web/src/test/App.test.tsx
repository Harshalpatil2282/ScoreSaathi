import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { LandingPage } from '../pages/LandingPage';
import { LoginPage } from '../pages/LoginPage';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';

describe('ScoreSaathi Frontend Smoke Tests', () => {
  it('renders LandingPage with credit improvement title, workflow, and interactive preview tabs', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Improve your credit score with a clear plan/i)).toBeInTheDocument();
    expect(screen.getByText(/Stage 01 • Plan/i)).toBeInTheDocument();
    expect(screen.getByText(/Stage 02 • Act/i)).toBeInTheDocument();
    expect(screen.getByText(/Stage 03 • Verify/i)).toBeInTheDocument();
    expect(screen.getByText(/Synthetic Preview/i)).toBeInTheDocument();
    expect(screen.getByText(/Safe-to-Spend ₹ Limit per Card/i)).toBeInTheDocument();
    expect(screen.getByText(/One-Tap Phone Calendar Export/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Card Picker' }));
    expect(screen.getByText(/Recommended Split Strategy/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Payday Split' }));
    expect(screen.getByText(/Exact ₹ Reconciliation/i)).toBeInTheDocument();
  });

  it('validates empty LoginPage form submission cleanly', async () => {
    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter>
            <LoginPage />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Sign in/i }));
    await waitFor(() => {
      expect(screen.getByText(/Valid email address is required/i)).toBeInTheDocument();
    });
  });

  it('fills synthetic demo credentials when helper button is clicked', () => {
    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter>
            <LoginPage />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Fill demo credentials/i }));
    const emailInput = screen.getByLabelText(/Email address/i) as HTMLInputElement;
    expect(emailInput.value).toBe('demo@scoresaathi.in');
  });

  it('renders markdown headings, bold highlights, and bullet lists without raw symbols', () => {
    const { container } = render(
      <MarkdownRenderer content={'## Payment Summary\n- Pay **₹5,200** before `5 Jan`\n- Keep utilisation under *30%*'} />,
    );
    expect(screen.getByText('Payment Summary')).toBeInTheDocument();
    expect(screen.getByText('₹5,200').tagName).toBe('STRONG');
    expect(screen.getByText('5 Jan').tagName).toBe('CODE');
    expect(screen.getByText('30%').tagName).toBe('EM');
    expect(container.textContent).not.toContain('##');
    expect(container.textContent).not.toContain('**');
  });
});
