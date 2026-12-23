import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarClock,
  CalendarCheck2,
  CreditCard,
  FileSearch,
  GitCompareArrows,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Scale,
  ScanLine,
  Settings,
  ShieldCheck,
  UploadCloud,
  WalletCards,
  X,
} from 'lucide-react';
import { BrandLogo, Badge } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { ThemeToggleButton } from '../context/ThemeContext';
import { api } from '../services/api';
import { formatDate } from '../utils/format';
import styles from './AppShell.module.css';

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  actionUrl: string | null;
  referenceDate: string | null;
  isRead: boolean;
}

const NAV_GROUPS = [
  {
    label: 'Plan',
    items: [
      { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
      { to: '/reports/upload', label: 'Upload Report', icon: UploadCloud },
      { to: '/reports/review', label: 'Review & Analysis', icon: FileSearch },
      { to: '/accounts', label: 'Credit Accounts', icon: CreditCard },
    ],
  },
  {
    label: 'Act',
    items: [
      { to: '/planner', label: 'Payment Planner', icon: WalletCards },
      { to: '/payday-split', label: 'Payday Split', icon: CalendarCheck2 },
      { to: '/card-picker', label: 'Card Picker', icon: ScanLine },
      { to: '/calendar', label: 'Payment Calendar', icon: CalendarClock },
      { to: '/coach', label: 'AI Credit Coach', icon: MessageSquareText },
    ],
  },
  {
    label: 'Verify',
    items: [
      { to: '/verification', label: 'Progress & Verify', icon: GitCompareArrows },
      { to: '/disputes', label: 'Disputes', icon: Scale },
    ],
  },
  {
    label: 'Account',
    items: [
      { to: '/settings', label: 'Profile & Settings', icon: Settings },
      { to: '/privacy', label: 'Privacy & Consent', icon: ShieldCheck },
    ],
  },
];

export const AppShell: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  useEffect(() => {
    setSidebarOpen(false);
    setNotifOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    let active = true;
    const loadNotifications = async () => {
      try {
        const res = await api.get('/notifications');
        if (active && res.data?.data) {
          setUnreadCount(res.data.data.unreadCount ?? 0);
          setNotifications(res.data.data.items ?? []);
        }
      } catch {
        // Non-blocking
      }
    };
    void loadNotifications();
    return () => {
      active = false;
    };
  }, [location.pathname]);

  const markRead = async (id: string, actionUrl: string | null) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
      if (actionUrl) navigate(actionUrl);
      setNotifOpen(false);
    } catch {
      // ignore
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const initials = (user?.fullName || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  return (
    <div className={styles.shell}>
      <div
        className={`${styles.overlay} ${sidebarOpen ? styles.overlayOpen : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`${styles.sidebar} ${sidebarOpen ? styles.sidebarOpen : ''}`} aria-label="Primary Navigation">
        <div className={styles.sidebarHeader}>
          <NavLink to="/dashboard">
            <BrandLogo />
          </NavLink>
          <button
            type="button"
            className={styles.menuBtn}
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={18} />
          </button>
        </div>

        <nav className={styles.navList}>
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <div className={styles.navSectionLabel}>{group.label}</div>
              {group.items.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  className={({ isActive }) =>
                    `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`
                  }
                >
                  <Icon size={17} />
                  <span>{label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className={styles.sidebarFooter}>
          {user?.isDemoAccount && <Badge tone="warning">Synthetic Demo Account</Badge>}
          <button
            type="button"
            onClick={handleLogout}
            className={styles.navLink}
            style={{ width: '100%', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left' }}
          >
            <LogOut size={17} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <div className={styles.mainArea}>
        <header className={styles.topbar}>
          <div className={styles.topbarLeft}>
            <button
              type="button"
              className={styles.menuBtn}
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={18} />
            </button>
            <span style={{ fontSize: 12.5, color: 'var(--color-text-muted)', fontWeight: 500 }}>
              Plan → Act → Verify
            </span>
          </div>

          <div className={styles.topbarRight}>
            <ThemeToggleButton />
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className={styles.bellBtn}
                onClick={() => setNotifOpen((o) => !o)}
                aria-label={`Notifications (${unreadCount} unread)`}
              >
                <Bell size={18} />
                {unreadCount > 0 && <span className={styles.bellDot}>{unreadCount}</span>}
              </button>

              {notifOpen && (
                <div className={styles.notifPopover}>
                  <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: 13.5 }}>Reminders & Alerts</strong>
                    <span style={{ fontSize: 11.5, color: 'var(--color-text-muted)' }}>{unreadCount} unread</span>
                  </div>
                  <div style={{ maxHeight: 340, overflowY: 'auto' }}>
                    {notifications.length === 0 ? (
                      <div style={{ padding: 20, textAlign: 'center', fontSize: 13, color: 'var(--color-text-muted)' }}>
                        No reminders yet.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => void markRead(n.id, n.actionUrl)}
                          style={{
                            display: 'block',
                            width: '100%',
                            textAlign: 'left',
                            padding: '12px 14px',
                            background: n.isRead ? 'var(--color-bg-elevated)' : 'var(--color-bg-active)',
                            border: 'none',
                            borderBottom: '1px solid var(--color-border)',
                            cursor: 'pointer',
                          }}
                        >
                          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text-primary)' }}>{n.title}</div>
                          <div style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 3 }}>{n.message}</div>
                          {n.referenceDate && (
                            <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginTop: 4 }}>
                              Reference: {formatDate(n.referenceDate)}
                            </div>
                          )}
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <NavLink to="/settings" className={styles.userChip}>
              <span className={styles.avatar}>{initials}</span>
              <span className={styles.userNameText} style={{ fontSize: 13, fontWeight: 600 }}>
                {user?.fullName?.split(' ')[0]}
              </span>
            </NavLink>
          </div>
        </header>

        <main className={styles.content}>
          <Outlet />
        </main>
      </div>
    </div>
  );
};
