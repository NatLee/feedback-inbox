import {
  ArrowRight,
  Globe,
  FileCheck2,
  KeyRound,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Settings,
  Sun,
  X,
  type LucideIcon,
} from "lucide-react";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { useApp, useUser } from "../context";
import { ROLE_LABEL } from "../lib/format";
import { useModal } from "../lib/modal";
import { applyTheme, storedTheme, type ThemeChoice } from "../lib/theme";
import { ErrorBoundary } from "./ErrorBoundary";
import { Loading } from "./ui";

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

const NAV: NavItem[] = [
  { to: "/", label: "總覽", icon: LayoutDashboard, end: true },
  { to: "/inbox", label: "收件匣", icon: Inbox },
  { to: "/review", label: "待審回信", icon: FileCheck2 },
  { to: "/sites", label: "網站", icon: Globe },
  { to: "/connections", label: "連線與存取", icon: KeyRound },
  { to: "/settings", label: "設定", icon: Settings },
];

function Brand() {
  return (
    <Link to="/" className="brand flex items-center gap-3">
      <img src="/favicon.svg" alt="" className="size-8" />
      <span className="leading-tight">
        <span className="brand-name">Feedback Inbox</span>
        <span className="brand-tag">來信工作桌</span>
      </span>
    </Link>
  );
}

function navClass(isActive: boolean): string {
  return isActive ? "desk-nav-link is-active" : "desk-nav-link";
}

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="flex flex-col gap-1">
      {NAV.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          onClick={onNavigate}
          className={({ isActive }) => navClass(isActive)}
        >
          <Icon className="size-4" />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

const THEMES: { value: ThemeChoice; label: string; icon: LucideIcon }[] = [
  { value: "light", label: "淺色", icon: Sun },
  { value: "dark", label: "深色", icon: Moon },
  { value: "system", label: "跟系統", icon: Monitor },
];

interface ThemeControls {
  theme: ThemeChoice;
  onThemeChange: (theme: ThemeChoice) => void;
}

function ThemeToggle({ theme, onThemeChange }: ThemeControls) {
  return (
    <div
      className="theme-switch"
      role="radiogroup"
      aria-label="外觀"
    >
      {THEMES.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          role="radio"
          aria-checked={theme === value}
          title={label}
          onClick={() => onThemeChange(value)}
        >
          <Icon className="size-4" />
          <span className="sr-only">{label}</span>
        </button>
      ))}
    </div>
  );
}

function SidebarFooter({ theme, onThemeChange }: ThemeControls) {
  const { logout, meta } = useApp();
  const user = useUser();
  return (
    <div className="rail-foot flex flex-col gap-2 pt-3">
      <div className="flex items-center gap-1">
        <span className="flex min-w-0 flex-1 items-center gap-2 px-2 py-2">
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700 dark:bg-brand-950 dark:text-brand-300">
            {Array.from(user.display_name)[0]}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">
              {user.display_name}
            </span>
            <span className="block truncate text-xs text-zinc-500 dark:text-zinc-400">
              {ROLE_LABEL[user.role]}
              {meta ? `・v${meta.version}` : ""}
            </span>
          </span>
        </span>
        <button
          className="btn btn-ghost px-2"
          onClick={() => void logout()}
          title="登出"
        >
          <LogOut className="size-4" />
          <span className="sr-only">登出</span>
        </button>
      </div>
      <ThemeToggle theme={theme} onThemeChange={onThemeChange} />
    </div>
  );
}

export function Layout() {
  const [theme, setTheme] = useState<ThemeChoice>(storedTheme);
  useEffect(() => applyTheme(theme), [theme]);
  const [open, setOpen] = useState(false);
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname]);
  const drawer = useRef<HTMLDivElement>(null);
  useModal(drawer, open, () => setOpen(false));

  return (
    <div className="desk-app min-h-screen lg:flex">
      <aside className="desk-rail sticky top-0 hidden h-screen shrink-0 flex-col gap-6 lg:flex">
        <div className="px-2">
          <Brand />
        </div>
        <div className="flex-1 overflow-y-auto">
          <SidebarNav />
          <Link to="/inbox?status=open&sort=oldest" className="rail-shortcut">
            查看待處理訊息
            <ArrowRight className="size-4" />
          </Link>
        </div>
        <SidebarFooter theme={theme} onThemeChange={setTheme} />
      </aside>

      <header className="desk-mobile-bar sticky top-0 z-30 flex items-center justify-between px-4 py-3 lg:hidden">
        <Brand />
        <button
          className="btn btn-ghost px-2"
          onClick={() => setOpen(true)}
          aria-label="開啟選單"
        >
          <Menu className="size-5" />
        </button>
      </header>

      {open && (
        <div ref={drawer} className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-zinc-950/50"
            onClick={() => setOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="選單"
            className="desk-drawer absolute inset-y-0 left-0 flex w-72 max-w-full flex-col gap-6 px-4 py-4"
          >
            <div className="flex items-center justify-between px-2">
              <Brand />
              <button
                className="btn btn-ghost px-2"
                onClick={() => setOpen(false)}
                aria-label="關閉選單"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <SidebarNav onNavigate={() => setOpen(false)} />
            </div>
            <SidebarFooter theme={theme} onThemeChange={setTheme} />
          </div>
        </div>
      )}

      <main className="min-w-0 flex-1">
        <ErrorBoundary resetKey={location.pathname}>
          <Suspense
            fallback={
              <PageBody>
                <div className="calm-loading">
                  <Loading />
                </div>
              </PageBody>
            }
          >
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
    </div>
  );
}

export function PageBody({ children }: { children: ReactNode }) {
  return (
    <div className="page-body mx-auto px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
      {children}
    </div>
  );
}
