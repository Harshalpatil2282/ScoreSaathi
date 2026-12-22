import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import { ThemeProvider } from '../context/ThemeContext';
import { AppShell } from '../layouts/AppShell';
import { AccountsPage } from '../pages/AccountsPage';
import { CardPickerPage } from '../pages/CardPickerPage';
import { api } from '../services/api';

vi.mock('../services/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/api')>();
  return {
    ...actual,
    api: {
      ...actual.api,
      get: vi.fn(),
      post: vi.fn(),
      patch: vi.fn(),
    },
  };
});

const MOCK_USER = {
  id: 'u1',
  email: 'demo@scoresaathi.in',
  fullName: 'Aarav Kulkarni',
  preferredLanguage: 'en' as const,
  monthlyIncomeInr: 95000,
  monthlyBudgetInr: 35000,
  targetUtilisationPct: 30,
  emailVerified: true,
  isDemoAccount: true,
  createdAt: '2026-10-15T10:00:00Z',
};

const MOCK_ADVISOR_DATA = {
  reportId: 'r-dec',
  reportDate: '2026-12-18',
  isSynthetic: true,
  portfolio: {
    targetUtilisationPct: 30,
    totalCardBalance: 81860,
    totalCreditLimit: 180000,
    overallUtilisationPct: 45.48,
    totalSafeToSpendInr: 0,
    usableCardCount: 2,
    overdueCardCount: 0,
    missingLimitCount: 0,
    cards: [
      {
        accountId: 'hdfc',
        lenderName: 'HDFC Bank',
        maskedAccountNumber: 'XXXX-XXXX-4521',
        accountStatus: 'ACTIVE',
        interestRateApr: 42,
        dueDayOfMonth: 5,
        currentBalance: 51960,
        creditLimit: 100000,
        overdueAmount: 0,
        daysPastDue: 0,
        targetUtilisationPct: 30,
        targetBalanceInr: 30000,
        currentUtilisationPct: 51.96,
        availableCreditInr: 48040,
        safeToSpendInr: 0,
        amountOverTargetInr: 21960,
        amountOverLimitInr: 0,
        status: 'OVER_TARGET',
        headline: 'Over 30% target by ₹21,960',
        note: 'Pause new spending here if possible.',
      },
      {
        accountId: 'icici',
        lenderName: 'ICICI Bank',
        maskedAccountNumber: 'XXXX-XXXX-8890',
        accountStatus: 'ACTIVE',
        interestRateApr: 38.4,
        dueDayOfMonth: 18,
        currentBalance: 29900,
        creditLimit: 80000,
        overdueAmount: 0,
        daysPastDue: 0,
        targetUtilisationPct: 30,
        targetBalanceInr: 24000,
        currentUtilisationPct: 37.38,
        availableCreditInr: 50100,
        safeToSpendInr: 0,
        amountOverTargetInr: 5900,
        amountOverLimitInr: 0,
        status: 'OVER_TARGET',
        headline: 'Over 30% target by ₹5,900',
        note: 'Pause new spending here if possible.',
      },
    ],
  },
};

function setupMocks() {
  vi.mocked(api.post).mockImplementation(async (url: string) => {
    if (url === '/auth/refresh') {
      return { data: { data: { accessToken: 'tok', user: MOCK_USER } } };
    }
    return { data: { data: {} } };
  });

  vi.mocked(api.get).mockImplementation(async (url: string) => {
    if (url === '/notifications') {
      return { data: { data: { unreadCount: 0, items: [] } } };
    }
    if (url.startsWith('/accounts/card-advisor')) {
      return { data: { data: MOCK_ADVISOR_DATA } };
    }
    if (url === '/accounts') {
      return {
        data: {
          data: MOCK_ADVISOR_DATA.portfolio.cards.map((c) => ({
            id: c.accountId,
            lenderName: c.lenderName,
            maskedAccountNumber: c.maskedAccountNumber,
            accountType: 'CREDIT_CARD',
            accountStatus: c.accountStatus,
            currentBalance: c.currentBalance,
            creditLimit: c.creditLimit,
            overdueAmount: 0,
            minimumDue: 2000,
            emiAmount: null,
            interestRateApr: c.interestRateApr,
            utilisationPct: c.currentUtilisationPct,
            dueDayOfMonth: c.dueDayOfMonth,
            openedDate: '2022-04-12',
            daysPastDue: 0,
            paymentStatusText: 'STD',
            userNotes: null,
            paymentHistories: [],
          })),
        },
      };
    }
    return { data: { data: [] } };
  });
}

describe('System QA: Card Picker & Safe-to-Spend navigation and logic', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupMocks();
  });

  it('navigates from Accounts "Should I Swipe This?" button directly to Card Picker without redirecting home', async () => {
    render(
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/accounts']}>
              <Routes>
                <Route element={<AppShell />}>
                  <Route path="/accounts" element={<AccountsPage />} />
                  <Route path="/card-picker" element={<CardPickerPage />} />
                </Route>
              </Routes>
            </MemoryRouter>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>,
    );

    // Safe-to-Spend badges render on Credit Accounts page
    await waitFor(() => {
      expect(screen.getByText(/Over 30% target by ₹21,960/i)).toBeInTheDocument();
      expect(screen.getByText(/Over 30% target by ₹5,900/i)).toBeInTheDocument();
    });

    // Click "Should I Swipe This?" button
    fireEvent.click(screen.getByRole('button', { name: /Should I Swipe This\?/i }));

    // Should render Card Picker page properly (NOT redirect to /)
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Should I Swipe This\?/i })).toBeInTheDocument();
      expect(screen.getByText(/Pay via UPI or Debit Card instead/i)).toBeInTheDocument();
    });
  });

  it('recalculates USE_CARD and SPLIT_CARD_AND_UPI cleanly when live balances are adjusted', async () => {
    render(
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/card-picker']}>
              <Routes>
                <Route element={<AppShell />}>
                  <Route path="/card-picker" element={<CardPickerPage />} />
                </Route>
              </Routes>
            </MemoryRouter>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Pay via UPI or Debit Card instead/i)).toBeInTheDocument();
    });

    // Zero purchase amount shows clean prompt
    const amtInput = screen.getByLabelText(/How much are you planning to spend/i);
    fireEvent.change(amtInput, { target: { value: '0' } });
    expect(screen.getByText(/Enter a purchase amount to compare your cards/i)).toBeInTheDocument();

    // Enter ₹10,000 and open live balance adjuster
    fireEvent.change(amtInput, { target: { value: '10000' } });
    fireEvent.click(screen.getByRole('button', { name: /Adjust live balances/i }));

    // Lower ICICI balance from ₹29,900 -> ₹10,000 (30% of ₹80,000 = ₹24,000 => ₹14,000 safe)
    const iciciInput = screen.getByPlaceholderText('29900');
    fireEvent.change(iciciInput, { target: { value: '10000' } });

    await waitFor(() => {
      expect(screen.getByText(/Use ICICI Bank \(XXXX-XXXX-8890\)/i)).toBeInTheDocument();
    });

    // Increase purchase to ₹25,000 => triggers exact Split: ₹14,000 ICICI + ₹11,000 UPI/Debit
    fireEvent.click(screen.getByRole('button', { name: '₹25,000' }));
    await waitFor(() => {
      expect(screen.getByText(/Split: ₹14,000 on ICICI Bank \+ ₹11,000 UPI\/Debit/i)).toBeInTheDocument();
    });
  });
});
