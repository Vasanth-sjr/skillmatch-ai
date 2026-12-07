// One sidebar component, both portals.
//
// It is mounted by the layout, never by a page. The previous student
// sidebar was imported by each page individually, which is how pages
// drifted apart from one another.
//
// On desktop it floats: inset from the viewport edge, frosted, rounded,
// beside the main panel rather than flush against it. Below 768px the
// same markup becomes a slide-over drawer.

import { useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { PanelLeftClose, PanelLeft, LogOut, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { SkillMatchLogo } from "@/components/SkillMatchLogo";
import { navFor, isNavItemActive, PortalRole, NavItem } from "@/components/shell/navConfig";
import { initials } from "@/lib/design/presentation";

export interface SidebarCounts {
  /** Applicants still sitting at "applied", i.e. nobody has looked. */
  candidates?: number;
}

interface PortalSidebarProps {
  role: PortalRole;
  collapsed: boolean;
  onToggleCollapse: () => void;
  /** Drawer state, mobile only. */
  mobileOpen: boolean;
  onCloseMobile: () => void;
  counts?: SidebarCounts;
  user?: { name: string; subline?: string } | null;
  onSignOut?: () => void;
}

export function PortalSidebar({
  role, collapsed, onToggleCollapse, mobileOpen, onCloseMobile,
  counts, user, onSignOut,
}: PortalSidebarProps) {
  const groups = navFor(role);

  return (
    <>
      {/* Scrim. Mobile only; clicking it closes the drawer. */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-drawer bg-black/40 md:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label={role === "employer" ? "Employer navigation" : "Student navigation"}
        className={cn(
          // Shared: frosted white, hairline, rounded, column layout.
          "bg-surface/80 backdrop-blur-md border border-hairline rounded-sidebar",
          "flex flex-col p-md shrink-0",
          "transition-[width,transform] duration-state-change ease-state-change",
          // Desktop: floats beside the main panel, sticky, full height
          // minus the 16px inset top and bottom.
          "md:sticky md:top-md md:h-[calc(100dvh-32px)] md:translate-x-0",
          collapsed ? "md:w-20" : "md:w-sidebar",
          // Mobile: a slide-over drawer.
          "fixed inset-y-0 left-0 z-drawer w-[min(86vw,320px)] md:z-sidebar",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <SidebarBrand
          role={role}
          collapsed={collapsed}
          onToggleCollapse={onToggleCollapse}
          onCloseMobile={onCloseMobile}
        />

        <nav className="flex-1 overflow-y-auto mt-lg -mx-1 px-1">
          {groups.map(group => (
            <div key={group.heading} className="mb-lg last:mb-0">
              {/* Sentence case, never uppercase: the design system bans
                  uppercase micro-labels. Hidden when collapsed, where
                  there is no room for it to mean anything. */}
              {!collapsed && (
                <p className="px-3 mb-1.5 text-body-sm text-muted-foreground">{group.heading}</p>
              )}
              <ul className="space-y-0.5">
                {group.items.map(item => (
                  <li key={item.href}>
                    <SidebarLink
                      item={item}
                      collapsed={collapsed}
                      count={item.badge ? counts?.[item.badge] : undefined}
                      onNavigate={onCloseMobile}
                    />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <SidebarUser
          user={user}
          collapsed={collapsed}
          onSignOut={onSignOut}
        />
      </aside>
    </>
  );
}

function SidebarBrand({
  role, collapsed, onToggleCollapse, onCloseMobile,
}: {
  role: PortalRole; collapsed: boolean;
  onToggleCollapse: () => void; onCloseMobile: () => void;
}) {
  return (
    <div className="flex items-center gap-2 min-w-0">
      <Link
        to={role === "employer" ? "/hr/dashboard" : "/dashboard"}
        className={cn(
          "flex items-center gap-2 min-w-0 rounded-full",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
        )}
      >
        <SkillMatchLogo size="sm" iconOnly={collapsed} />
      </Link>

      {/* The employer portal says so under the wordmark. Hidden when
          collapsed; truncates rather than pushing the toggle off. */}
      {!collapsed && role === "employer" && (
        <span className="text-body-sm text-muted-foreground truncate">HR Portal</span>
      )}

      <div className="ml-auto flex items-center shrink-0">
        {/* The toggle is shrink-0 and the brand truncates, so a long
            wordmark can never collide with it — it used to. */}
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className={cn(
            "hidden md:inline-flex items-center justify-center h-9 w-9 rounded-full text-muted-foreground",
            "hover:bg-surface-subtle hover:text-ink transition-colors duration-state-change",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
          )}
        >
          {collapsed
            ? <PanelLeft className="h-5 w-5 stroke-[1.5]" />
            : <PanelLeftClose className="h-5 w-5 stroke-[1.5]" />}
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className={cn(
            "md:hidden inline-flex items-center justify-center h-11 w-11 rounded-full text-muted-foreground",
            "hover:bg-surface-subtle hover:text-ink transition-colors duration-state-change",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
          )}
        >
          <X className="h-5 w-5 stroke-[1.5]" />
        </button>
      </div>
    </div>
  );
}

function SidebarLink({
  item, collapsed, count, onNavigate,
}: {
  item: NavItem; collapsed: boolean; count?: number; onNavigate: () => void;
}) {
  const { pathname } = useLocation();
  const active = isNavItemActive(item.href, pathname);
  const Icon = item.icon;

  // Hidden when zero or unknown: a badge reading "0" is noise, and one
  // showing a number nobody can explain is worse.
  const showBadge = typeof count === "number" && count > 0;

  return (
    <Link
      to={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      title={collapsed ? item.label : undefined}
      className={cn(
        "flex items-center gap-3 h-10 px-3 rounded-full min-w-0",
        "transition-colors duration-state-change ease-state-change",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
        collapsed && "justify-center px-0",
        active
          ? "bg-surface text-ink shadow-sm"
          : "text-muted-foreground hover:bg-surface-subtle hover:text-ink",
      )}
    >
      <Icon className="h-5 w-5 shrink-0 stroke-[1.5]" aria-hidden="true" />
      {!collapsed && <span className="text-label-lg truncate">{item.label}</span>}
      {!collapsed && showBadge && (
        <span
          className="ml-auto shrink-0 inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-ink font-mono text-mono-score tabular-nums text-surface"
          title={`${count} ${item.badgeMeaning ?? "items"}`}
          aria-label={`${count} ${item.badgeMeaning ?? "items"}`}
        >
          {count}
        </span>
      )}
    </Link>
  );
}

function SidebarUser({
  user, collapsed, onSignOut,
}: {
  user?: { name: string; subline?: string } | null;
  collapsed: boolean;
  onSignOut?: () => void;
}) {
  if (!user) return null;

  return (
    <div className="pt-md mt-md border-t border-hairline">
      <div className={cn("flex items-center gap-2 min-w-0", collapsed && "justify-center")}>
        <span
          aria-hidden="true"
          className="shrink-0 inline-flex items-center justify-center h-9 w-9 rounded-full bg-surface-subtle text-label-md text-ink"
        >
          {initials(user.name)}
        </span>

        {!collapsed && (
          <div className="min-w-0 flex-1">
            <p className="text-label-md text-ink truncate">{user.name}</p>
            {user.subline && (
              <p className="text-body-sm text-muted-foreground truncate [overflow-wrap:anywhere]">
                {user.subline}
              </p>
            )}
          </div>
        )}

        {onSignOut && (
          <button
            type="button"
            onClick={onSignOut}
            aria-label="Sign out"
            title="Sign out"
            className={cn(
              "shrink-0 inline-flex items-center justify-center h-9 w-9 rounded-full text-muted-foreground",
              "hover:bg-surface-subtle hover:text-ink transition-colors duration-state-change",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
              collapsed && "hidden",
            )}
          >
            <LogOut className="h-5 w-5 stroke-[1.5]" />
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Traps focus inside the drawer while it is open and restores it on close.
 *
 * Without this, tabbing out of an open drawer lands on the page behind
 * the scrim — controls a sighted user can see are covered, and a
 * keyboard user cannot tell they have left.
 */
export function useDrawerFocus(open: boolean, onClose: () => void) {
  const containerRef = useRef<HTMLElement | null>(null);
  const restoreRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;

    restoreRef.current = document.activeElement as HTMLElement | null;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "Tab") return;

      const root = containerRef.current;
      if (!root) return;
      const focusable = root.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      restoreRef.current?.focus?.();
    };
  }, [open, onClose]);

  return containerRef;
}
