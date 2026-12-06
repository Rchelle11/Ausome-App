import type { DictKey } from "@/lib/i18n";

export type NavItem = { href: string; key: DictKey; icon: string; highlight?: boolean };
export type NavGroup = { key: DictKey | null; items: NavItem[] };

/**
 * The menu is organised around what a parent needs, in order:
 * help in a hard moment first, then everyday tracking, then growth,
 * then support for the parent, then account settings.
 */
export const NAV_GROUPS: NavGroup[] = [
  { key: null, items: [{ href: "/dashboard", key: "home", icon: "Home" }] },
  {
    key: "groupHard",
    items: [
      { href: "/help-now", key: "helpNow", icon: "Compass", highlight: true },
      { href: "/calmsteps", key: "calmsteps", icon: "Heart" },
      { href: "/assistant", key: "assistant", icon: "Bot" },
    ],
  },
  {
    key: "groupDaily",
    items: [
      { href: "/tracker", key: "journal", icon: "ClipboardList" },
      { href: "/communication", key: "communication", icon: "MessageCircle" },
      { href: "/routines", key: "routines", icon: "CalendarCheck" },
      { href: "/feeding", key: "feeding", icon: "Utensils" },
      { href: "/sleep-health", key: "sleepHealth", icon: "Moon" },
    ],
  },
  {
    key: "groupGrowth",
    items: [
      { href: "/development", key: "development", icon: "Sprout" },
      { href: "/milestones", key: "milestones", icon: "Flag" },
      { href: "/emotions", key: "emotions", icon: "Smile" },
      { href: "/sensory", key: "sensory", icon: "Sparkles" },
      { href: "/daily-living", key: "dailyLiving", icon: "Shirt" },
      { href: "/learning", key: "learning", icon: "Puzzle" },
      { href: "/therapy", key: "therapy", icon: "Stethoscope" },
      { href: "/specialists", key: "specialists", icon: "UserSearch" },
    ],
  },
  {
    key: "groupYou",
    items: [
      { href: "/for-you", key: "forYou", icon: "HeartHandshake" },
      { href: "/community", key: "community", icon: "Users" },
      { href: "/learn", key: "learn", icon: "BookOpen" },
      { href: "/reports", key: "reports", icon: "FileText" },
    ],
  },
  {
    key: "groupAccount",
    items: [
      { href: "/children", key: "children", icon: "Baby" },
      { href: "/settings", key: "settings", icon: "Settings" },
    ],
  },
];

export const NAV: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

/** Phone bottom bar. The centre item is the big "What to do?" button; the last slot opens the full grouped menu. */
export const BOTTOM_NAV: NavItem[] = [
  { href: "/dashboard", key: "home", icon: "Home" },
  { href: "/tracker", key: "journal", icon: "ClipboardList" },
  { href: "/help-now", key: "helpShort", icon: "Compass", highlight: true },
  { href: "/for-you", key: "forYou", icon: "HeartHandshake" },
];
