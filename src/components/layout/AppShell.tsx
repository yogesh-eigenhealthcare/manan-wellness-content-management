"use client";

import { ROLE_LABELS } from "@/types/content";
import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  Columns3,
  Film,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  ScanSearch,
  Search,
  Settings,
  Share2,
  X,
} from "lucide-react";
import { LoginScreen } from "@/components/auth/LoginScreen";
import { StudioLogo } from "@/components/ui/StudioLogo";
import { useAuth } from "@/contexts/AuthContext";
import { useContent } from "@/contexts/ContentContext";
import { isGate1Pending, isGate2Pending } from "@/lib/workflow";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, profile, loading: authLoading, role, isAdmin, signOut } = useAuth();
  const content = useContent();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");
  const profileMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(e.target as Node)
      ) {
        setProfileMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setProfileMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [profileMenuOpen]);

  const pendingApprovalsCount = useMemo(
    () =>
      content.items.filter(
        (i) => isGate1Pending(i.status) || isGate2Pending(i.status)
      ).length,
    [content.items]
  );

  if (authLoading) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[var(--bg-app)] text-sm text-[var(--text-muted)]">
        Connecting to Manan Wellness Studio
      </main>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = globalSearch.trim();
    router.push(q ? `/content?q=${encodeURIComponent(q)}` : "/content");
  };

  const navItems: {
    href: string;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    match: (path: string) => boolean;
  }[] = [
    {
      href: "/dashboard",
      label: "Dashboard",
      icon: <LayoutDashboard className="h-4 w-4 shrink-0" strokeWidth={1.5} />,
      match: (p) => p === "/" || p === "/dashboard",
    },
    {
      href: "/content",
      label: "Content",
      icon: <Film className="h-4 w-4 shrink-0" strokeWidth={1.5} />,
      badge: content.items.length,
      match: (p) => p.startsWith("/content"),
    },
    {
      href: "/board",
      label: "Board",
      icon: <Columns3 className="h-4 w-4 shrink-0" strokeWidth={1.5} />,
      badge: pendingApprovalsCount > 0 ? pendingApprovalsCount : undefined,
      match: (p) => p.startsWith("/board"),
    },
    {
      href: "/calendar",
      label: "Posting Calendar",
      icon: <CalendarDays className="h-4 w-4 shrink-0" strokeWidth={1.5} />,
      match: (p) => p === "/calendar",
    },
    {
      href: "/insights",
      label: "Pipeline Insights",
      icon: <BarChart3 className="h-4 w-4 shrink-0" strokeWidth={1.5} />,
      match: (p) => p.startsWith("/insights"),
    },
    {
      href: "/docs",
      label: "Docs",
      icon: <BookOpen className="h-4 w-4 shrink-0" strokeWidth={1.5} />,
      match: (p) => p.startsWith("/docs"),
    },
    {
      href: "/social-insights",
      label: "Social Media Insights",
      icon: <Share2 className="h-4 w-4 shrink-0" strokeWidth={1.5} />,
      match: (p) => p.startsWith("/social-insights"),
    },
    {
      href: "/web-analytics",
      label: "Web & App Analytics",
      icon: <Globe className="h-4 w-4 shrink-0" strokeWidth={1.5} />,
      match: (p) => p.startsWith("/web-analytics"),
    },
    {
      href: "/seo",
      label: "SEO & AI Search",
      icon: <ScanSearch className="h-4 w-4 shrink-0" strokeWidth={1.5} />,
      match: (p) => p.startsWith("/seo"),
    },
  ];

  const isSettingsActive = (pathname || "").startsWith("/settings");

  const initials = (profile?.displayName || profile?.email || "M")
    .trim()
    .charAt(0)
    .toUpperCase();

  const sidebarBody = (
    <div className="flex h-full flex-col justify-between px-3 py-4">
      <div className="space-y-4">
        <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-3 pb-4">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-white p-1.5">
            <img
              src="https://mananwellness.com/svg/manan-logo.svg"
              alt=""
              className="h-5 w-auto"
            />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[var(--text-primary)]">Manan Wellness</div>
            <div className="mt-0.5 text-xs text-[var(--text-muted)]">
              {role ? ROLE_LABELS[role] : ""}
            </div>
          </div>
        </div>

        <nav aria-label="Primary studio navigation" className="space-y-1">
          {navItems.map((item) => {
            const active = item.match(pathname || "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                onClick={() => setMobileMenuOpen(false)}
                className={`studio-nav-link flex h-10 w-full items-center justify-between rounded-lg px-3 text-sm transition-colors duration-150 ${
                  active
                    ? "bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                }`}
              >
                <span className="flex items-center gap-3">
                  <span
                    className={
                      active ? "text-[var(--accent-text)]" : "text-[var(--text-muted)]"
                    }
                  >
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined ? (
                  <span
                    className={`font-mono-meta text-xs ${
                      active ? "text-[var(--accent-text)]" : "text-[var(--text-muted)]"
                    }`}
                  >
                    {item.badge}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Bottom Settings Link */}
      <div className="border-t border-[var(--border-subtle)] pt-3">
        <Link
          href="/settings"
          aria-current={isSettingsActive ? "page" : undefined}
          onClick={() => setMobileMenuOpen(false)}
          className={`studio-nav-link flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm transition-colors duration-150 ${
            isSettingsActive
              ? "bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]"
              : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          }`}
        >
          <Settings
            className={`h-4 w-4 shrink-0 ${
              isSettingsActive ? "text-[var(--accent-text)]" : "text-[var(--text-muted)]"
            }`}
            strokeWidth={1.5}
          />
          <span>Settings</span>
        </Link>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* YouTube Studio Full-Width 56px Header Bar */}
      <header className="studio-deep sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation"
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] lg:hidden"
          >
            <Menu className="h-4 w-4" strokeWidth={1.5} />
          </button>

          <Link href="/dashboard" className="group flex items-center gap-2.5">
            <StudioLogo size="md" />
            <div className="flex flex-col">
              <span className="font-display text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                Content Studio
              </span>
              <span className="font-mono-meta -mt-0.5 text-[10px] text-[var(--text-muted)]">
                Manan Wellness
              </span>
            </div>
          </Link>
        </div>

        {/* Center Global Search */}
        <search className="hidden max-w-md flex-1 sm:block">
          <form onSubmit={handleGlobalSearch} className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              strokeWidth={1.5}
            />
            <input
              type="search"
              aria-label="Search across studio"
              spellCheck={false}
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Search across your studio"
              className="studio-raised h-9 w-full rounded-lg border pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
          </form>
        </search>

        {/* Right User Profile Avatar */}
        <div ref={profileMenuRef} className="relative flex items-center">
          <button
            type="button"
            onClick={() => setProfileMenuOpen((prev) => !prev)}
            aria-label="Open profile menu"
            aria-expanded={profileMenuOpen}
            aria-haspopup="menu"
            className="flex size-9 items-center justify-center overflow-hidden rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] text-sm font-semibold text-[var(--accent-text)] transition-colors hover:border-[var(--accent)]"
          >
            {profile?.photoURL || user.photoURL ? (
              <img
                src={profile?.photoURL || user.photoURL || ""}
                alt={profile?.displayName || "Profile avatar"}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <span>{initials}</span>
            )}
          </button>

          {profileMenuOpen ? (
            <div
              role="menu"
              className="studio-surface absolute right-0 top-11 z-50 w-60 rounded-2xl border border-[var(--border-strong)] p-2 shadow-lg"
            >
              <div className="border-b border-[var(--border-subtle)] px-3 py-2.5">
                <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                  {profile?.displayName || user.displayName || "Team user"}
                </p>
                <p className="truncate text-xs text-[var(--text-muted)]">
                  {profile?.email || user.email || ""}
                </p>
                <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-raised)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-text)]">
                  <span
                    className="inline-block h-1.5 w-1.5 rounded-full"
                    style={{
                      backgroundColor: isAdmin ? "var(--positive)" : "var(--accent)",
                    }}
                  />
                  {role ? ROLE_LABELS[role] : ""}
                </span>
              </div>

              <div className="mt-1 space-y-0.5">
                <Link
                  href="/settings"
                  role="menuitem"
                  onClick={() => setProfileMenuOpen(false)}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <Settings className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
                  <span>Settings</span>
                </Link>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    void signOut();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[var(--danger)] transition-colors hover:bg-[var(--bg-hover)]"
                >
                  <LogOut className="h-4 w-4" strokeWidth={1.5} />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </header>

      <div className="flex flex-1">
        {/* Desktop 240px Sidebar */}
        <aside className="studio-deep hidden w-60 shrink-0 border-r lg:sticky lg:top-14 lg:block lg:h-[calc(100dvh-3.5rem)]">
          {sidebarBody}
        </aside>

        {/* Mobile Sidebar Drawer */}
        {mobileMenuOpen ? (
          <div className="fixed inset-0 z-40 flex lg:hidden">
            <div
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-black/55"
            />
            <aside className="studio-deep relative z-50 h-full w-64 border-r">
              <div className="flex h-14 items-center justify-between border-b border-[var(--border-subtle)] px-4">
                <span className="text-sm font-medium text-[var(--text-primary)]">
                  Studio menu
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation"
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                >
                  <X className="h-4 w-4" strokeWidth={1.5} />
                </button>
              </div>
              <div className="h-[calc(100%-3.5rem)]">{sidebarBody}</div>
            </aside>
          </div>
        ) : null}

        {/* Fluid Content Canvas */}
        <main className="w-full min-w-0 flex-1 p-3 sm:p-4">
          {children}
        </main>
      </div>
    </div>
  );
}
