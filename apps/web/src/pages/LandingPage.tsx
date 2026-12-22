import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  FileSearch,
  GitCompareArrows,
  Languages,
  Lock,
  Scale,
  ShieldCheck,
  WalletCards,
} from 'lucide-react';
import { Badge, BrandLogo, Button, ProgressBar } from '../components/ui';
import { ThemeToggleButton } from '../context/ThemeContext';
import styles from './LandingPage.module.css';

export const LandingPage: React.FC = () => {
  return (
    <div className={styles.page}>
      <header className={styles.nav}>
        <Link to="/">
          <BrandLogo />
        </Link>
        <nav className={styles.navLinks} aria-label="Landing navigation">
          <a href="#workflow">How It Works</a>
          <a href="#features">Features</a>
          <a href="#security">Security</a>
        </nav>
        <div className={styles.navActions}>
          <ThemeToggleButton compact />
          <Link to="/login">
            <Button variant="ghost">Sign in</Button>
          </Link>
          <Link to="/register">
            <Button>Get started</Button>
          </Link>
        </div>
      </header>

      <main>
        <section className={styles.hero}>
          <div>
            <span className={styles.eyebrow}>
              <ShieldCheck size={14} /> Built for Indian borrowers • INR-first
            </span>
            <h1 className={styles.heroTitle}>
              Understand your credit report. Plan every rupee. Verify every update.
            </h1>
            <p className={styles.heroSub}>
              ScoreSaathi turns dense Indian credit reports into a clear, budget-aware monthly repayment plan—then compares your next uploaded report to verify what actually changed.
            </p>
            <div className={styles.heroCtas}>
              <Link to="/register">
                <Button size="lg">
                  Create free account <ArrowRight size={16} />
                </Button>
              </Link>
              <Link to="/login">
                <Button variant="secondary" size="lg">
                  Try synthetic demo
                </Button>
              </Link>
            </div>
            <div className={styles.heroTrust}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={14} color="var(--color-teal-500)" /> Deterministic ₹ math (no AI guessing)
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={14} color="var(--color-teal-500)" /> English, हिन्दी & मराठी coach
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={14} color="var(--color-teal-500)" /> No bureau password required
              </span>
            </div>
          </div>

          <div className={styles.previewCard} aria-label="Sample credit improvement preview">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div>
                <div style={{ fontSize: 12, color: 'var(--color-text-muted)', fontWeight: 600 }}>
                  REPORT-TO-REPORT VERIFICATION
                </div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 700, marginTop: 2 }}>
                  Oct 2026 → Dec 2026
                </div>
              </div>
              <Badge tone="warning">Synthetic Preview</Badge>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 18 }}>
              <div style={{ background: 'var(--color-bg-app)', border: '1px solid var(--color-border)', borderRadius: 12, padding: 14 }}>
                <div style={{ fontSize: 11.5, color: 'var(--color-text-muted)' }}>Card Utilisation</div>
                <div className="num" style={{ fontSize: 22, fontWeight: 800, marginTop: 4, color: 'var(--color-text-primary)' }}>
                  61.5% → 45.5%
                </div>
                <div style={{ marginTop: 8 }}>
                  <ProgressBar valuePct={45.5} tone="teal" height={6} />
                </div>
              </div>
              <div style={{ background: 'var(--color-teal-50)', borderRadius: 12, padding: 14, border: '1px solid var(--color-teal-border)' }}>
                <div style={{ fontSize: 11.5, color: 'var(--color-teal-700)' }}>Planned Changes</div>
                <div className="num" style={{ fontSize: 22, fontWeight: 800, marginTop: 4, color: 'var(--color-teal-700)' }}>
                  3 of 4 Verified
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--color-teal-700)', marginTop: 6 }}>
                  Overdue ₹4,500 → ₹0
                </div>
              </div>
            </div>

            <div className={styles.previewRow}>
              <div>
                <div style={{ fontWeight: 600 }}>HDFC Bank • XXXX-4521</div>
                <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Overdue clearance planned</div>
              </div>
              <Badge tone="success">Verified</Badge>
            </div>
            <div className={styles.previewRow}>
              <div>
                <div style={{ fontWeight: 600 }}>ICICI Bank • XXXX-8890</div>
                <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Utilisation 42.8% → 37.4%</div>
              </div>
              <Badge tone="success">Verified</Badge>
            </div>
            <div className={styles.previewRow}>
              <div>
                <div style={{ fontWeight: 600 }}>Axis Bank • PL-XXXX-3319</div>
                <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Principal down ₹15,850</div>
              </div>
              <Badge tone="warning">Partially Verified</Badge>
            </div>
          </div>
        </section>

        <section id="workflow" className={styles.band}>
          <div className={styles.sectionInner}>
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>One clear three-stage journey</h2>
              <p className={styles.sectionSub}>
                Most apps stop at showing a score. ScoreSaathi helps you plan with real numbers, act within your monthly budget, and verify updates on your next report.
              </p>
            </div>

            <div className="grid-3">
              <div className={styles.stageCard}>
                <div className={styles.stageStep}>Stage 01 • Plan</div>
                <FileSearch size={26} color="var(--color-link)" style={{ marginBottom: 12 }} />
                <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>Analyse your credit report</h3>
                <p style={{ color: 'var(--color-text-secondary)', fontSize: 13.5, lineHeight: 1.6 }}>
                  Upload a text-based PDF or enter accounts manually. Review every extracted balance, limit, overdue figure, and enquiry before confirming.
                </p>
              </div>

              <div className={styles.stageCard}>
                <div className={styles.stageStep}>Stage 02 • Act</div>
                <WalletCards size={26} color="var(--color-link)" style={{ marginBottom: 12 }} />
                <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>Follow a realistic ₹ plan</h3>
                <p style={{ color: 'var(--color-text-secondary)', fontSize: 13.5, lineHeight: 1.6 }}>
                  Enter your monthly repayment budget. Our deterministic engine reserves EMIs and minimum dues first, clears overdues, then targets high-utilisation cards and high-APR debt.
                </p>
              </div>

              <div className={styles.stageCard}>
                <div className={styles.stageStep}>Stage 03 • Verify</div>
                <GitCompareArrows size={26} color="var(--color-link)" style={{ marginBottom: 12 }} />
                <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>Compare your next report</h3>
                <p style={{ color: 'var(--color-text-secondary)', fontSize: 13.5, lineHeight: 1.6 }}>
                  Upload a newer report later and verify each account change: Verified, Partially Verified, Not Yet Reflected, or Requires Manual Review.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="features" className={styles.trustSection}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Designed for clarity and trust</h2>
            <p className={styles.sectionSub}>
              Every calculation is transparent and testable. AI is reserved for plain-language explanations and dispute letter drafts—never for inventing financial numbers.
            </p>
          </div>
          <div className="grid-3">
            <div className={styles.stageCard}>
              <Languages size={22} color="var(--color-teal-500)" style={{ marginBottom: 10 }} />
              <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>Multilingual AI Credit Coach</h3>
              <p style={{ fontSize: 13.5, color: 'var(--color-text-secondary)' }}>
                Ask ScoreSaathi AI to explain your payment plan, overdue status, or credit terms in plain English, हिन्दी, or मराठी using de-identified context only.
              </p>
            </div>
            <div className={styles.stageCard}>
              <Scale size={22} color="var(--color-teal-500)" style={{ marginBottom: 10 }} />
              <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>RBI-Aware Reference Tracking</h3>
              <p style={{ fontSize: 13.5, color: 'var(--color-text-secondary)' }}>
                Uses configurable RBI reporting reference dates (weekly cycle effective July 1, 2026) and tracks dispute timelines under RBI circular RBI/2023-24/72.
              </p>
            </div>
            <div id="security" className={styles.stageCard}>
              <Lock size={22} color="var(--color-teal-500)" style={{ marginBottom: 10 }} />
              <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>Privacy-First Architecture</h3>
              <p style={{ fontSize: 13.5, color: 'var(--color-text-secondary)' }}>
                Private object storage for PDFs, AES-256-GCM field encryption, strict user data isolation, explicit consent controls, and one-click account deletion.
              </p>
            </div>
          </div>
        </section>

        <section className={styles.ctaBanner}>
          <div>
            <h2 style={{ fontSize: 26, fontWeight: 800, color: '#FFFFFF' }}>
              Understand Your Credit. Plan Your Payments. Track Your Progress.
            </h2>
            <p style={{ marginTop: 8, fontSize: 14.5, color: 'rgba(255,255,255,0.78)' }}>
              Explore the full synthetic demo workflow or upload your own report securely.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <Link to="/register">
              <Button variant="teal" size="lg">
                Start with ScoreSaathi <ArrowRight size={16} />
              </Button>
            </Link>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <div>
            <BrandLogo />
            <p style={{ marginTop: 8, maxWidth: 460 }}>
              ScoreSaathi is not affiliated with TransUnion CIBIL, Experian, Equifax, CRIF High Mark, or the RBI. We never promise guaranteed score increases or store credit bureau passwords.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 20, alignItems: 'center' }}>
            <Link to="/login">Sign in</Link>
            <Link to="/register">Register</Link>
            <Link to="/forgot-password">Reset Password</Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
