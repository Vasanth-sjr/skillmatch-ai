// Navigation for both portals, defined once.
//
// The student sidebar used to be a flat list of twelve items rendered
// inline by each page, which is how pages ended up with slightly
// different copies of it. One definition, one component, mounted by the
// layout.
//
// Labels are the short forms from the design brief. Grouping is what
// makes twelve items readable in a 256px column: without headings the
// list is a wall, and "ATS Check" sitting between "AI Analysis" and
// "Skill Reviews" tells you nothing about why they are neighbours.

import {
  LayoutDashboard, Briefcase, ClipboardList, Map, Brain, ClipboardCheck,
  Star, Video, BookOpen, User, Printer, FileText, Settings,
  Users, BarChart3, UserCircle, type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /**
   * Which count, if any, belongs on this row. The badge renders only
   * when the shell can supply a real number — never a placeholder.
   */
  badge?: "candidates";
  /** What the badge counts, for its title and aria-label. */
  badgeMeaning?: string;
}

export interface NavGroup {
  /** Sentence case, small and gray. Not a heading anyone clicks. */
  heading: string;
  items: NavItem[];
}

export const STUDENT_NAV: NavGroup[] = [
  {
    heading: "Main",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
      { label: "Careers", href: "/careers", icon: Briefcase },
      // No badge here. "Applications needing your attention" was
      // declared but never supplied, and it could not be: nothing
      // records whether a student has seen a status change, so any
      // number put in that circle would be invented.
      { label: "Applications", href: "/applications", icon: ClipboardList },
    ],
  },
  {
    heading: "AI Toolkit",
    items: [
      { label: "Roadmap", href: "/roadmap", icon: Map },
      { label: "AI Analysis", href: "/ai-analysis", icon: Brain },
      { label: "ATS Check", href: "/ats-check", icon: ClipboardCheck },
      { label: "Skill Reviews", href: "/skill-reviews", icon: Star },
      { label: "Interviews", href: "/interviews", icon: Video },
      { label: "Learning", href: "/learning", icon: BookOpen },
    ],
  },
  {
    heading: "Profile",
    items: [
      { label: "Profile", href: "/profile", icon: User },
      { label: "Resume", href: "/resume", icon: Printer },
      // Added deliberately. The route has always worked but had no nav
      // entry, so the only way in was a pointer on another page.
      { label: "Resume Builder", href: "/resume-builder", icon: FileText },
    ],
  },
  {
    heading: "Account",
    items: [
      { label: "Settings", href: "/settings", icon: Settings },
      // "AI Assistant" appears in the design brief's nav but has no
      // route and no handler in this app. Shipping it would be a row
      // that does nothing, so it is omitted rather than faked.
    ],
  },
];

export const EMPLOYER_NAV: NavGroup[] = [
  {
    heading: "Main",
    items: [
      { label: "Dashboard", href: "/hr/dashboard", icon: LayoutDashboard },
      {
        label: "Candidates",
        href: "/hr/candidates",
        icon: Users,
        badge: "candidates",
        badgeMeaning: "candidates you have not reviewed",
      },
      { label: "Jobs", href: "/hr/jobs", icon: Briefcase },
    ],
  },
  {
    heading: "Insights",
    items: [
      // Likewise no badge: a review is either written or it is not,
      // so there is no "awaiting your verdict" state to count.
      { label: "Reviews", href: "/hr/reviews", icon: FileText },
      { label: "Reports", href: "/hr/reports", icon: BarChart3 },
    ],
  },
  {
    heading: "Account",
    items: [
      { label: "Profile", href: "/hr/profile", icon: UserCircle },
      { label: "Settings", href: "/hr/settings", icon: Settings },
      // "Quick Search" is a nav row in the brief, but the only search
      // this app has is the HR global search component, which lives in
      // the top bar where a search belongs. A row duplicating it would
      // add a second way to reach the same thing.
    ],
  },
];

export type PortalRole = "student" | "employer";

export function navFor(role: PortalRole): NavGroup[] {
  return role === "employer" ? EMPLOYER_NAV : STUDENT_NAV;
}

/**
 * Whether a nav row is the current page.
 *
 * Exact match rather than prefix, with one exception: a detail route
 * like /hr/candidates/:id should light up its list row. Prefix matching
 * everywhere would light "Dashboard" on every /hr/* page, since
 * /hr/dashboard is not a prefix of them but a naive startsWith on "/"
 * would be.
 */
export function isNavItemActive(href: string, pathname: string): boolean {
  if (pathname === href) return true;
  return pathname.startsWith(`${href}/`);
}
