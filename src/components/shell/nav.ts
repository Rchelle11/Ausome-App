import type { DictKey } from "@/lib/i18n";

export type NavItem = { href: string; key: DictKey; icon: string; highlight?: boolean; match?: string[] };
export type NavGroup = { key: DictKey | null; items: NavItem[] };

/**
 * Main destinations, shown first on desktop and as the phone bottom bar.
 * `match` lists the pages that belong to a hub, so the hub stays highlighted there.
 */
export const PRIMARY_NAV: NavItem[] = [
  { href: "/parent/dashboard", key: "home", icon: "Home", match: ["/dashboard"] },
  { href: "/my-child", key: "tracker", icon: "Sprout",
    match: ["/children", "/tracker", "/development", "/milestones", "/communication", "/sensory", "/feeding", "/sleep-health", "/therapy", "/reports"] },
  { href: "/activities", key: "activities", icon: "Puzzle", match: ["/routines", "/learning", "/daily-living", "/emotions"] },
  { href: "/community", key: "communityShort", icon: "Users" },
  { href: "/profile", key: "profile", icon: "UserRound", match: ["/settings", "/billing", "/support", "/specialists", "/messages", "/notifications", "/for-you", "/learn", "/calmsteps"] },
];

/** Shown right under the main places on desktop; on phones they live on Home, Profile and the AI button. */
export const DESKTOP_EXTRA: NavItem[] = [
  { href: "/specialists", key: "specialistsShort", icon: "UserSearch" },
  { href: "/assistant", key: "assistant", icon: "Bot" },
];

/** Help in a hard moment stays one tap away on every screen. */
export const HELP_NAV: NavItem = { href: "/help-now", key: "helpNow", icon: "Compass", highlight: true };

/** Messages and notifications: in the sidebar under Help and as icons in the phone top bar. */
export const INBOX_NAV: NavItem[] = [
  { href: "/messages", key: "messages", icon: "MessageCircle" },
  { href: "/notifications", key: "notifications", icon: "Bell" },
];

/** Everything else, grouped by what a parent needs. Shown under "More". */
export const NAV_GROUPS: NavGroup[] = [
  {
    key: "groupHard",
    items: [
      HELP_NAV,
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
    ],
  },
  {
    key: "groupYou",
    items: [
      { href: "/for-you", key: "forYou", icon: "HeartHandshake" },
      { href: "/learn", key: "learn", icon: "BookOpen" },
      { href: "/reports", key: "reports", icon: "FileText" },
    ],
  },
  {
    key: "groupAccount",
    items: [
      { href: "/messages", key: "messages", icon: "MessageCircle" },
      { href: "/notifications", key: "notifications", icon: "Bell" },
      { href: "/children", key: "children", icon: "Baby" },
      { href: "/billing", key: "billing", icon: "Star" },
      { href: "/settings", key: "settings", icon: "Settings" },
      { href: "/support", key: "support", icon: "LifeBuoy" },
    ],
  },
];

export const NAV: NavItem[] = [...PRIMARY_NAV, ...NAV_GROUPS.flatMap((g) => g.items)];
