import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  CalendarCheck2,
  CalendarPlus,
  CheckCircle2,
  FileSearch,
  GitCompareArrows,
  Languages,
  Lock,
  Scale,
  ScanLine,
  ShieldCheck,
  Smartphone,
  Split,
  UploadCloud,
  WalletCards,
} from 'lucide-react';
import { Badge, BrandLogo, Button, ProgressBar } from '../components/ui';
import { ThemeToggleButton } from '../context/ThemeContext';
import styles from './LandingPage.module.css';

type PreviewTab = 'verify' | 'picker' | 'payday';

export const LandingPage: React.FC = () => {
  const [previewTab, setPreviewTab] = useState<PreviewTab>('verify');

  return (
    <div className={styles.page}>
      <div className={styles.navWrap}>
        <header className={styles.nav}>
          <Link to="/">
            <BrandLogo />
          </Link>
          <nav className={styles.navLinks} aria-label="Landing navigation">
            <a href="#workflow">How It Works</a>
            <a href="#copilot">Smart Tools</a>
            <a href="#features">All Features</a>
            <a href="#security">Privacy</a>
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
      </div>

      <main>
        {/* HERO SECTION */}
        <section className={styles.hero}>
          <div>
            <span className={styles.eyebrow}>
              <ShieldCheck size={14} /> Help Users Improve Their Credit Score • India (INR)
            </span>
            <h1 className={styles.heroTitle}>
              Improve your credit score with a clear plan you can actually verify.
            </h1>
            <p className={styles.heroSub}>
              ScoreSaathi helps Indian borrowers understand complex credit reports, plan every rupee within their monthly budget, avoid high card utilisation before spending, and verify real changes on future reports.
            </p>
            <div className={styles.heroCtas}>
              <Link to="/register">
                <Button size="lg">
                  Create free account <ArrowRight size={16} />
                </Button>
              </Link>
              <Link to="/login">
                <Button variant="secondary" size="lg">
                  Explore synthetic demo
                </Button>
              </Link>
            </div>
            <div className={styles.heroTrust}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={14} color="var(--color-teal-500)" /> Exact ₹ deterministic math
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={14} color="var(--color-teal-500)" /> English, हिन्दी & मराठी AI Coach
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={14} color="var(--color-teal-500)" /> Zero bureau passwords needed
              </span>
            </div>
          </div>

          {/* Interactive Product Preview (Clearly Labelled Synthetic Data) */}
          <div className={styles.previewCard} aria-label="Interactive product preview">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <div>
                <div style={{ fontSize: 11, color: 'var(--color-text-muted)', fontWeight: 700, letterSpacing: '0.06em' }}>
                  LIVE WORKFLOW PREVIEW
                </div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 700, marginTop: 2 }}>
                  {previewTab === 'verify'
                    ? 'Oct 2026 → Dec 2026'
                    : previewTab === 'picker'
                      ? 'Should I Swipe ₹25,000?'
                      : 'Salary Day Split (₹35,000)'}
                </div>
              </div>
              <Badge tone="warning">Synthetic Preview</Badge>
            </div>

            <div className={styles.previewTabs} role="tablist" aria-label="Preview feature tabs">
              <button
                type="button"
                role="tab"
                aria-selected={previewTab === 'verify'}
                onClick={() => setPreviewTab('verify')}
                className={`${styles.previewTab} ${previewTab === 'verify' ? styles.previewTabActive : ''}`}
              >
                Verification
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={previewTab === 'picker'}
                onClick={() => setPreviewTab('picker')}
                className={`${styles.previewTab} ${previewTab === 'picker' ? styles.previewTabActive : ''}`}
              >
                Card Picker
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={previewTab === 'payday'}
                onClick={() => setPreviewTab('payday')}
                className={`${styles.previewTab} ${previewTab === 'payday' ? styles.previewTabActive : ''}`}
              >
                Payday Split
              </button>
            </div>

            {previewTab === 'verify' && (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
                  <div style={{ background: 'var(--color-bg-app)', border: '1px solid var(--color-border)', borderRadius: 12, padding: 13 }}>
                    <div style={{ fontSize: 11.5, color: 'var(--color-text-muted)' }}>Card Utilisation</div>
                    <div className="num" style={{ fontSize: 20, fontWeight: 800, marginTop: 4, color: 'var(--color-text-primary)' }}>
                      61.5% → 45.5%
                    </div>
                    <div style={{ marginTop: 8 }}>
                      <ProgressBar valuePct={45.5} tone="teal" height={6} />
                    </div>
                  </div>
                  <div style={{ background: 'var(--color-teal-50)', borderRadius: 12, padding: 13, border: '1px solid var(--color-teal-border)' }}>
                    <div style={{ fontSize: 11.5, color: 'var(--color-teal-700)' }}>Tracked Changes</div>
                    <div className="num" style={{ fontSize: 20, fontWeight: 800, marginTop: 4, color: 'var(--color-teal-700)' }}>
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
                    <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Overdue clearance reflected</div>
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
                    <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Principal reduced by ₹15,850</div>
                  </div>
                  <Badge tone="warning">Partially Verified</Badge>
                </div>
              </>
            )}

            {previewTab === 'picker' && (
              <>
                <div style={{ padding: 14, borderRadius: 12, background: 'var(--color-info-bg)', border: '1px solid var(--color-info-border)', marginBottom: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 13.5, color: 'var(--color-info-text)' }}>
                    <Split size={16} /> Recommended Split Strategy
                  </div>
                  <p style={{ fontSize: 12.5, color: 'var(--color-text-primary)', marginTop: 4 }}>
                    Put <strong className="num">₹14,000</strong> on ICICI Card (stays at 30%) and pay <strong className="num">₹11,000</strong> via UPI/Debit.
                  </p>
                </div>
                <div className={styles.previewRow}>
                  <div>
                    <div style={{ fontWeight: 600 }}>ICICI Bank • Safe-to-Spend</div>
                    <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Before 30% planning cap</div>
                  </div>
                  <span className="num" style={{ fontWeight: 700, color: 'var(--color-teal-700)' }}>₹14,000</span>
                </div>
                <div className={styles.previewRow}>
                  <div>
                    <div style={{ fontWeight: 600 }}>HDFC Bank • Paused Card</div>
                    <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Over target — avoid new spends</div>
                  </div>
                  <Badge tone="danger">Over Target</Badge>
                </div>
                <div className={styles.previewRow}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--color-text-secondary)' }}>
                    <Smartphone size={14} /> Zero mental math at checkout
                  </div>
                  <Badge tone="info">Instant</Badge>
                </div>
              </>
            )}

            {previewTab === 'payday' && (
              <>
                <div style={{ padding: 12, borderRadius: 12, background: 'var(--color-teal-50)', border: '1px solid var(--color-teal-border)', marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12.5, color: 'var(--color-teal-700)', fontWeight: 600 }}>Exact ₹ Reconciliation</span>
                  <span className="num" style={{ fontWeight: 800, color: 'var(--color-teal-700)' }}>₹35,000 Planned</span>
                </div>
                <div className={styles.previewRow}>
                  <div>
                    <div style={{ fontWeight: 600 }}>1. Pay Immediately</div>
                    <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Overdue + dues within 7 days</div>
                  </div>
                  <span className="num" style={{ fontWeight: 700 }}>₹9,700</span>
                </div>
                <div className={styles.previewRow}>
                  <div>
                    <div style={{ fontWeight: 600 }}>2. Keep Aside / Auto-Pay</div>
                    <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Later EMIs & minimum dues</div>
                  </div>
                  <span className="num" style={{ fontWeight: 700 }}>₹12,960</span>
                </div>
                <div className={styles.previewRow}>
                  <div>
                    <div style={{ fontWeight: 600 }}>3. Extra Credit-Health Boost</div>
                    <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Highest-utilisation card payoff</div>
                  </div>
                  <span className="num" style={{ fontWeight: 700, color: 'var(--color-teal-700)' }}>₹12,340</span>
                </div>
              </>
            )}
          </div>
        </section>

        {/* WORKFLOW SECTION */}
        <section id="workflow" className={styles.band}>
          <div className={styles.sectionInner}>
            <div className={styles.sectionHeader}>
              <div className={styles.sectionEyebrow}>Core Philosophy</div>
              <h2 className={styles.sectionTitle}>One clear three-stage journey</h2>
              <p className={styles.sectionSub}>
                ScoreSaathi replaces confusion with a structured cycle—so you always know where you stand, what to pay next, and whether it updated on your report.
              </p>
            </div>

            <div className="grid-3">
              <div className={styles.stageCard}>
                <div className={styles.stageStep}>Stage 01 • Plan</div>
                <FileSearch size={26} color="var(--color-link)" style={{ margin: '4px 0' }} />
                <h3 style={{ fontSize: 18, fontWeight: 700 }}>Analyse your credit report</h3>
                <p style={{ color: 'var(--color-text-secondary)', fontSize: 13.5, lineHeight: 1.6 }}>
                  Upload a text-based PDF or enter accounts manually. Review every extracted balance, limit, overdue figure, and enquiry before saving.
                </p>
              </div>

              <div className={styles.stageCard}>
                <div className={styles.stageStep}>Stage 02 • Act</div>
                <WalletCards size={26} color="var(--color-link)" style={{ margin: '4px 0' }} />
                <h3 style={{ fontSize: 18, fontWeight: 700 }}>Follow a realistic ₹ plan</h3>
                <p style={{ color: 'var(--color-text-secondary)', fontSize: 13.5, lineHeight: 1.6 }}>
                  Our deterministic 5-step planner reserves EMIs & minimum dues first, checks for budget shortfalls, clears overdues, then targets high-utilisation and high-APR debt.
                </p>
              </div>

              <div className={styles.stageCard}>
                <div className={styles.stageStep}>Stage 03 • Verify</div>
                <GitCompareArrows size={26} color="var(--color-link)" style={{ margin: '4px 0' }} />
                <h3 style={{ fontSize: 18, fontWeight: 700 }}>Compare your next report</h3>
                <p style={{ color: 'var(--color-text-secondary)', fontSize: 13.5, lineHeight: 1.6 }}>
                  Upload a newer report later and verify each account change: Verified, Partially Verified, Not Yet Reflected, or Requires Manual Review.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ZERO-RECALL CO-PILOT TOOLS */}
        <section id="copilot" className={styles.trustSection}>
          <div className={styles.sectionHeader}>
            <div className={styles.sectionEyebrow}>Zero-Recall Co-Pilot</div>
            <h2 className={styles.sectionTitle}>Built so you don’t have to remember every credit rule</h2>
            <p className={styles.sectionSub}>
              People don’t miss credit health goals out of carelessness—they get overwhelmed juggling dates, limits, and percentages across apps. ScoreSaathi removes that mental load.
            </p>
          </div>

          <div className="grid-2">
            <div className={styles.toolCard}>
              <div className={styles.iconBox}>
                <ShieldCheck size={20} />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                  <h3 style={{ fontSize: 16.5, fontWeight: 700 }}>Safe-to-Spend ₹ Limit per Card</h3>
                  <Badge tone="success">Exact Math</Badge>
                </div>
                <p style={{ fontSize: 13.5, color: 'var(--color-text-secondary)', lineHeight: 1.55 }}>
                  See one clear rupee number instead of calculating 30% limits in your head. Overdue or closed cards are automatically paused at ₹0 to prevent further damage.
                </p>
              </div>
            </div>

            <div className={styles.toolCard}>
              <div className={styles.iconBox}>
                <ScanLine size={20} />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                  <h3 style={{ fontSize: 16.5, fontWeight: 700 }}>“Should I Swipe This?” Card Picker</h3>
                  <Badge tone="info">Pre-Purchase</Badge>
                </div>
                <p style={{ fontSize: 13.5, color: 'var(--color-text-secondary)', lineHeight: 1.55 }}>
                  Type any planned expense before checkout to see the safest card to swipe, an exact Card + UPI/Debit split when needed, and any combined portfolio utilisation warning.
                </p>
              </div>
            </div>

            <div className={styles.toolCard}>
              <div className={styles.iconBox}>
                <CalendarCheck2 size={20} />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                  <h3 style={{ fontSize: 16.5, fontWeight: 700 }}>Payday Split Checklist</h3>
                  <Badge tone="success">Auto-Pilot</Badge>
                </div>
                <p style={{ fontSize: 13.5, color: 'var(--color-text-secondary)', lineHeight: 1.55 }}>
                  Pick your salary date (safely clamped in short months & leap years) and get 3 reconciled buckets—Pay Immediately, Keep Aside, and Credit-Health Boost—with one-tap Copy ₹ and Mark Paid.
                </p>
              </div>
            </div>

            <div className={styles.toolCard}>
              <div className={styles.iconBox}>
                <CalendarPlus size={20} />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                  <h3 style={{ fontSize: 16.5, fontWeight: 700 }}>One-Tap Phone Calendar Export (.ics)</h3>
                  <Badge tone="info">RFC 5545</Badge>
                </div>
                <p style={{ fontSize: 13.5, color: 'var(--color-text-secondary)', lineHeight: 1.55 }}>
                  Send every due date, suggested payment window, RBI reporting reference date, and 30-day verification check-in directly to Google Calendar, Apple Calendar, or Outlook—zero duplicates on re-import.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ALL PLATFORM FEATURES */}
        <section id="features" className={styles.band}>
          <div className={styles.sectionInner}>
            <div className={styles.sectionHeader}>
              <div className={styles.sectionEyebrow}>Complete Platform</div>
              <h2 className={styles.sectionTitle}>Everything inside ScoreSaathi</h2>
              <p className={styles.sectionSub}>
                Every calculation is transparent, deterministic, and testable. ScoreSaathi AI is strictly reserved for clear explanations and editable dispute drafts—never for inventing financial figures.
              </p>
            </div>

            <div className="grid-3">
              <div className={styles.stageCard}>
                <div className={`${styles.iconBox} ${styles.iconBoxLink}`} style={{ marginBottom: 6 }}>
                  <UploadCloud size={20} />
                </div>
                <h3 style={{ fontSize: 16, fontWeight: 700 }}>PDF Parsing & Human Review</h3>
                <p style={{ fontSize: 13.5, color: 'var(--color-text-secondary)', lineHeight: 1.55 }}>
                  Modular FastAPI PDF extraction with safe fallback for scanned files. Edit accounts, credit limits, enquiries, and dates before confirming.
                </p>
              </div>

              <div className={styles.stageCard}>
                <div className={`${styles.iconBox} ${styles.iconBoxLink}`} style={{ marginBottom: 6 }}>
                  <BarChart3 size={20} />
                </div>
                <h3 style={{ fontSize: 16, fontWeight: 700 }}>Credit Health Dashboard</h3>
                <p style={{ fontSize: 13.5, color: 'var(--color-text-secondary)', lineHeight: 1.55 }}>
                  Reported score gauge with date, total balances, card utilisation charts, overdue alerts, DPD history, and priority-ranked observations.
                </p>
              </div>

              <div className={styles.stageCard}>
                <div className={`${styles.iconBox} ${styles.iconBoxLink}`} style={{ marginBottom: 6 }}>
                  <WalletCards size={20} />
                </div>
                <h3 style={{ fontSize: 16, fontWeight: 700 }}>5-Step Budget Repayment Planner</h3>
                <p style={{ fontSize: 13.5, color: 'var(--color-text-secondary)', lineHeight: 1.55 }}>
                  Exact integer-paise allocation with budget shortfall warnings, before/after utilisation charts, multiple scenarios, and action tracking.
                </p>
              </div>

              <div className={styles.stageCard}>
                <div className={`${styles.iconBox} ${styles.iconBoxLink}`} style={{ marginBottom: 6 }}>
                  <Languages size={20} />
                </div>
                <h3 style={{ fontSize: 16, fontWeight: 700 }}>Multilingual ScoreSaathi AI Coach</h3>
                <p style={{ fontSize: 13.5, color: 'var(--color-text-secondary)', lineHeight: 1.55 }}>
                  Ask questions about your report, payment plan, or credit terms in plain English, हिन्दी, or मराठी with clean formatted responses.
                </p>
              </div>

              <div className={styles.stageCard}>
                <div className={`${styles.iconBox} ${styles.iconBoxLink}`} style={{ marginBottom: 6 }}>
                  <Scale size={20} />
                </div>
                <h3 style={{ fontSize: 16, fontWeight: 700 }}>Dispute Drafts & RBI Tracker</h3>
                <p style={{ fontSize: 13.5, color: 'var(--color-text-secondary)', lineHeight: 1.55 }}>
                  Draft formal verification letters for genuinely inaccurate entries and track the RBI 30-day window (21 lender + 9 bureau, circular RBI/2023-24/72).
                </p>
              </div>

              <div className={styles.stageCard}>
                <div className={`${styles.iconBox} ${styles.iconBoxLink}`} style={{ marginBottom: 6 }}>
                  <GitCompareArrows size={20} />
                </div>
                <h3 style={{ fontSize: 16, fontWeight: 700 }}>RBI Reporting Reference Dates</h3>
                <p style={{ fontSize: 13.5, color: 'var(--color-text-secondary)', lineHeight: 1.55 }}>
                  Aligned with RBI weekly incremental reporting directions (effective July 1, 2026: 9th, 16th, 23rd, and month-end) as configurable reference data.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* SECURITY & ETHICS */}
        <section id="security" className={styles.trustSection}>
          <div className={styles.sectionHeader}>
            <div className={styles.sectionEyebrow}>Security & Transparency</div>
            <h2 className={styles.sectionTitle}>Designed to earn your trust from day one</h2>
          </div>

          <div className={styles.securityGrid}>
            <div className={styles.securityCard}>
              <Lock size={20} color="var(--color-teal-500)" style={{ marginBottom: 10 }} />
              <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 6 }}>No Bureau Passwords</h3>
              <p style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
                Never asks for CIBIL/Experian logins, OTPs, or scrapes external websites.
              </p>
            </div>
            <div className={styles.securityCard}>
              <ShieldCheck size={20} color="var(--color-teal-500)" style={{ marginBottom: 10 }} />
              <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 6 }}>Encrypted & Private</h3>
              <p style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
                Private object storage for PDFs, AES-256-GCM field encryption, and strict per-user data isolation.
              </p>
            </div>
            <div className={styles.securityCard}>
              <Languages size={20} color="var(--color-teal-500)" style={{ marginBottom: 10 }} />
              <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 6 }}>De-Identified AI Only</h3>
              <p style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
                PAN, full account numbers, emails, and OTPs are redacted before ScoreSaathi AI sees any summary.
              </p>
            </div>
            <div className={styles.securityCard}>
              <CheckCircle2 size={20} color="var(--color-teal-500)" style={{ marginBottom: 10 }} />
              <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 6 }}>Honest Guidance</h3>
              <p style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
                Zero guaranteed point claims. Granular consent switches and permanent one-click account deletion.
              </p>
            </div>
          </div>
        </section>

        {/* CLOSING CTA */}
        <section style={{ padding: '0 24px' }}>
          <div className={styles.ctaBanner}>
            <div>
              <h2 style={{ fontSize: 26, fontWeight: 800, color: '#FFFFFF' }}>
                Start improving your credit health with clarity today.
              </h2>
              <p style={{ marginTop: 8, fontSize: 14.5, color: 'rgba(255,255,255,0.78)' }}>
                Try the complete workflow with our clearly labelled synthetic demo account—or upload your own report privately.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <Link to="/register">
                <Button variant="teal" size="lg">
                  Create free account <ArrowRight size={16} />
                </Button>
              </Link>
              <Link to="/login">
                <Button variant="secondary" size="lg">
                  Try demo login
                </Button>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <div>
            <BrandLogo />
            <p style={{ marginTop: 8, maxWidth: 480 }}>
              ScoreSaathi is not affiliated with TransUnion CIBIL, Experian, Equifax, CRIF High Mark, or the RBI. Displayed scores come solely from user-uploaded reports or clearly labelled synthetic demonstrations—never live bureau connections.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 20, alignItems: 'center', flexWrap: 'wrap' }}>
            <a href="#workflow">How It Works</a>
            <a href="#copilot">Smart Tools</a>
            <Link to="/login">Sign in</Link>
            <Link to="/register">Register</Link>
            <Link to="/forgot-password">Reset Password</Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
