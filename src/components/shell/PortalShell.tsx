// The portal shell: sidebar, top bar, main panel, mobile drawer and
// bottom bar. Both roles mount this; the role decides the accent and the
// navigation, nothing else.
//
// ── WHAT IS DELIBERATELY NOT HERE ─────────────────────────────────────
//
// There is no notification bell. The design calls for one, but this app
// has no notifications table and the brief forbids inventing a backend
// for it. A bell that can only ever say "you're all caught up" is not an
// empty state — it tells the user they have no notifications when the
// truth is that the product has none. Recorded in REPORT.md instead.
//
// The search is scoped to what each role can really search: the
// employer's existing candidate and job search, and for students the
// navigation itself. The previous student search called console.log.

import { ReactNode, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Menu, Search, Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { PortalSidebar, SidebarCounts } from "@/components/shell/PortalSidebar";
import { navFor, isNavItemActive, PortalRole } from "@/components/shell/navConfig";
import { SkillMatchLogo } from "@/components/SkillMatchLogo";
import { initials } from "@/lib/design/presentation";

interface PortalShellProps {
  role: PortalRole;
  children: ReactNode;
  counts?: SidebarCounts;
  user?: { name: string; subline?: string } | null;
  onSignOut?: () => void;
  /** Replaces the default navigation search, e.g. the HR global search. */
  search?: ReactNode;
}

export function PortalShell({
  role, children, counts, user, onSignOut, search,
}: PortalShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { pathname } = useLocation();

  // A route change closes the drawer. Without this, tapping a nav item
  // navigates behind a drawer that stays open over the new page.
  useEffect(() => { setDrawerOpen(false); }, [pathname]);

  // Escape closes it, and the page behind does not scroll while it is open.
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setDrawerOpen(false); };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [drawerOpen]);

  return (
    <div
      data-portal={role}
      className="min-h-dvh bg-canvas"
      style={{ backgroundImage: "var(--portal-wash)" }}
    >
      {/* Skip link: the first thing a keyboard user meets, and the only
          way past a long sidebar without tabbing through all of it. */}
      <a
        href="#main-content"
        className={cn(
          "sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-toast",
          "focus:px-4 focus:py-2 focus:rounded-full focus:bg-ink focus:text-surface focus:text-label-lg",
        )}
      >
        Skip to content
      </a>

      <div className="flex min-h-dvh md:p-md md:gap-md">
        <PortalSidebar
          role={role}
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed(c => !c)}
          mobileOpen={drawerOpen}
          onCloseMobile={() => setDrawerOpen(false)}
          counts={counts}
          user={user}
          onSignOut={onSignOut}
        />

        <div className="flex-1 min-w-0 flex flex-col">
          <MobileTopBar role={role} onOpenDrawer={() => setDrawerOpen(true)} user={user} />

          <main
            id="main-content"
            className={cn(
              "flex-1 min-w-0 bg-surface md:rounded-sidebar",
              "px-md py-lg md:p-xl",
              // Clears the floating bottom bar: its height plus a gap,
              // plus whatever the device's home indicator needs.
              "pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-xl",
            )}
          >
            <div className="max-w-[1280px] mx-auto min-w-0">
              <DesktopTopBar role={role} user={user} search={search} />
              {children}
            </div>
          </main>
        </div>
      </div>

      <MobileBottomBar role={role} />
    </div>
  );
}

/* ── Top bars ──────────────────────────────────────────────────────── */

function DesktopTopBar({
  role, user, search,
}: {
  role: PortalRole; user?: { name: string } | null; search?: ReactNode;
}) {
  // The avatar used to sit immediately after the search box, which is
  // capped at `max-w-xl` — so on a wide screen it floated in the middle
  // of the bar with empty space either side, attached to nothing.
  // `ml-auto` pins it to the right edge where a user menu belongs.
  //
  // It is also a link now. As a bare `aria-hidden` circle it was pure
  // decoration duplicating the sidebar's user block; a circle in that
  // corner is a universally understood way into your own account, and
  // one that did nothing when clicked was its own small bug.
  const accountHref = role === "employer" ? "/hr/profile" : "/profile";

  return (
    <div className="hidden md:flex items-center gap-md h-topbar mb-md">
      <div className="flex-1 min-w-0 max-w-xl">
        {search ?? <NavigationSearch role={role} />}
      </div>

      {user && (
        <Link
          to={accountHref}
          aria-label={`Your account — ${user.name}`}
          title={user.name}
          className={cn(
            "ml-auto shrink-0 inline-flex items-center justify-center h-10 w-10 rounded-full",
            "bg-surface-subtle text-label-md text-ink",
            "transition-colors duration-state-change hover:bg-hairline",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
          )}
        >
          <span aria-hidden="true">{initials(user.name)}</span>
        </Link>
      )}
    </div>
  );
}

function MobileTopBar({
  role, onOpenDrawer, user,
}: {
  role: PortalRole; onOpenDrawer: () => void; user?: { name: string } | null;
}) {
  return (
    <div className="md:hidden flex items-center gap-2 px-md h-topbar">
      <button
        type="button"
        onClick={onOpenDrawer}
        aria-label="Open navigation"
        className={cn(
          "inline-flex items-center justify-center h-11 w-11 -ml-2 rounded-full text-ink",
          "hover:bg-surface-subtle transition-colors duration-state-change",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
        )}
      >
        <Menu className="h-5 w-5 stroke-[1.5]" />
      </button>

      <Link
        to={role === "employer" ? "/hr/dashboard" : "/dashboard"}
        className="min-w-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2"
      >
        <SkillMatchLogo size="sm" />
      </Link>

      {user && (
        <span
          aria-hidden="true"
          className="ml-auto shrink-0 inline-flex items-center justify-center h-9 w-9 rounded-full bg-surface text-label-md text-ink border border-hairline"
        >
          {initials(user.name)}
        </span>
      )}
    </div>
  );
}

/* ── Search ────────────────────────────────────────────────────────── */

/**
 * Searches the navigation.
 *
 * Modest on purpose. The student portal has no cross-entity search
 * index, and the brief is explicit that a search with no data source
 * should be scoped to navigation rather than faked. Jumping to a page by
 * name is genuinely useful in a twelve-item sidebar, and it is true.
 */
function NavigationSearch({ role }: { role: PortalRole }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement>(null);

  const destinations = navFor(role).flatMap(g => g.items);
  const matches = query.trim()
    ? destinations.filter(d => d.label.toLowerCase().includes(query.trim().toLowerCase()))
    : [];

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const go = (href: string) => {
    setQuery("");
    setOpen(false);
    navigate(href);
  };

  return (
    <div ref={containerRef} className="relative">
      <form
        role="search"
        onSubmit={e => {
          e.preventDefault();
          if (matches.length > 0) go(matches[0].href);
        }}
      >
        <label htmlFor="portal-search" className="sr-only">Search pages</label>
        <Search
          className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground pointer-events-none"
          aria-hidden="true"
        />
        <input
          id="portal-search"
          type="search"
          value={query}
          onChange={e => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={e => { if (e.key === "Escape") setOpen(false); }}
          placeholder="Search pages"
          autoComplete="off"
          className={cn(
            "w-full h-10 pl-10 pr-4 rounded-full bg-surface-subtle text-body-md text-ink",
            "placeholder:text-muted-foreground border border-transparent",
            "focus:outline-none focus:border-hairline focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
            "transition-colors duration-state-change",
          )}
        />
      </form>

      {open && query.trim() && (
        <ul
          className="absolute z-popover mt-2 w-full rounded-card border border-hairline bg-surface shadow-lg p-1 max-h-72 overflow-y-auto"
          role="listbox"
          aria-label="Search results"
        >
          {matches.length === 0 && (
            <li className="px-3 py-2 text-body-md text-muted-foreground">No pages match "{query}"</li>
          )}
          {matches.map(m => {
            const Icon = m.icon;
            return (
              <li key={m.href}>
                <button
                  type="button"
                  onClick={() => go(m.href)}
                  className="w-full flex items-center gap-3 px-3 py-2 rounded-full text-left text-body-md text-ink hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)]"
                >
                  <Icon className="h-5 w-5 shrink-0 stroke-[1.5] text-muted-foreground" aria-hidden="true" />
                  {m.label}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ── Mobile bottom bar ─────────────────────────────────────────────── */

/**
 * Five slots, every one a real destination.
 *
 * The design puts Notifications in the fourth slot. This app has no
 * notifications, so that slot carries the role's second most-used list
 * instead rather than opening a permanently empty panel.
 */
function MobileBottomBar({ role }: { role: PortalRole }) {
  const { pathname } = useLocation();
  const [quickOpen, setQuickOpen] = useState(false);

  const groups = navFor(role);
  const all = groups.flatMap(g => g.items);
  const pick = (href: string) => all.find(i => i.href === href);

  const slots = role === "employer"
    ? [pick("/hr/dashboard"), pick("/hr/candidates"), pick("/hr/jobs"), pick("/hr/profile")]
    : [pick("/dashboard"), pick("/careers"), pick("/applications"), pick("/profile")];

  // Everything not already in the bar, so the "+" is a real shortcut
  // rather than a decoration.
  const quickActions = all.filter(i => !slots.some(s => s?.href === i.href));

  return (
    <>
      {quickOpen && (
        <div
          className="md:hidden fixed inset-0 z-drawer bg-black/40"
          onClick={() => setQuickOpen(false)}
          aria-hidden="true"
        />
      )}

      {quickOpen && (
        <div
          role="dialog"
          aria-label="Quick actions"
          aria-modal="true"
          className="md:hidden fixed inset-x-4 bottom-24 z-drawer rounded-card border border-hairline bg-surface shadow-lg p-md max-h-[60dvh] overflow-y-auto"
        >
          <div className="flex items-center justify-between mb-sm">
            <p className="text-title-md text-ink">Go to</p>
            <button
              type="button"
              onClick={() => setQuickOpen(false)}
              aria-label="Close quick actions"
              className="inline-flex items-center justify-center h-11 w-11 -mr-2 rounded-full text-muted-foreground hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)]"
            >
              <X className="h-5 w-5 stroke-[1.5]" />
            </button>
          </div>
          <ul className="grid grid-cols-2 gap-sm">
            {quickActions.map(item => {
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    to={item.href}
                    onClick={() => setQuickOpen(false)}
                    className="flex items-center gap-2 p-3 rounded-input bg-surface-subtle text-label-md text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)]"
                  >
                    <Icon className="h-5 w-5 shrink-0 stroke-[1.5]" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <nav
        aria-label="Primary"
        className={cn(
          "md:hidden fixed bottom-4 left-4 right-4 z-bottombar h-16",
          "rounded-full bg-surface/95 border border-hairline shadow-lg",
          "flex items-center justify-around px-md",
          "mb-[env(safe-area-inset-bottom)]",
        )}
      >
        {slots.slice(0, 2).map(item => item && (
          <BottomBarLink key={item.href} item={item} pathname={pathname} />
        ))}

        <button
          type="button"
          onClick={() => setQuickOpen(o => !o)}
          aria-label="Quick actions"
          aria-expanded={quickOpen}
          className={cn(
            "inline-flex items-center justify-center h-12 w-12 -mt-6 rounded-full bg-ink text-surface shadow-lg shrink-0",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
          )}
        >
          <Plus className={cn("h-6 w-6 stroke-[1.5] transition-transform duration-state-change", quickOpen && "rotate-45")} />
        </button>

        {slots.slice(2, 4).map(item => item && (
          <BottomBarLink key={item.href} item={item} pathname={pathname} />
        ))}
      </nav>
    </>
  );
}

function BottomBarLink({
  item, pathname,
}: {
  item: { label: string; href: string; icon: React.ComponentType<{ className?: string }> };
  pathname: string;
}) {
  const active = isNavItemActive(item.href, pathname);
  const Icon = item.icon;

  return (
    <Link
      to={item.href}
      aria-label={item.label}
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex flex-col items-center justify-center gap-0.5 h-11 w-11 rounded-full shrink-0",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)]",
        active ? "text-ink" : "text-muted-foreground",
      )}
    >
      <Icon className="h-5 w-5 stroke-[1.5]" />
      {/* A dot rather than a label: five labels do not fit, and the
          icon plus aria-label already name the destination. */}
      <span
        aria-hidden="true"
        className={cn("h-1 w-1 rounded-full", active ? "bg-ink" : "bg-transparent")}
      />
    </Link>
  );
}
