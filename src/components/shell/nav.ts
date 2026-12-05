import type { DictKey } from "@/lib/i18n";

export type NavItem = { href: string; key: DictKey; icon: string };

export const NAV: NavItem[] = [
  { href: "/dashboard", key: "dashboard", icon: "LayoutDashboard" },
  { href: "/children", key: "children", icon: "Baby" },
  { href: "/milestones", key: "milestones", icon: "Flag" },
  { href: "/communication", key: "communication", icon: "MessageCircle" },
  { href: "/sensory", key: "sensory", icon: "Sparkles" },
  { href: "/feeding", key: "feeding", icon: "Utensils" },
  { href: "/help-now", key: "helpNow", icon: "Compass" },
  { href: "/calmsteps", key: "calmsteps", icon: "Heart" },
  { href: "/routines", key: "routines", icon: "CalendarCheck" },
  { href: "/emotions", key: "emotions", icon: "Smile" },
  { href: "/learning", key: "learning", icon: "Puzzle" },
  { href: "/play", key: "play", icon: "Gamepad2" },
  { href: "/daily-living", key: "dailyLiving", icon: "Shirt" },
  { href: "/sleep-health", key: "sleepHealth", icon: "Moon" },
  { href: "/therapy", key: "therapy", icon: "Stethoscope" },
  { href: "/assistant", key: "assistant", icon: "Bot" },
  { href: "/for-you", key: "forYou", icon: "HeartHandshake" },
  { href: "/learn", key: "learn", icon: "BookOpen" },
  { href: "/reports", key: "reports", icon: "FileText" },
  { href: "/settings", key: "settings", icon: "Settings" },
];

export const BOTTOM_NAV: NavItem[] = [
  { href: "/dashboard", key: "home", icon: "Home" },
  { href: "/tracker", key: "tracker", icon: "ClipboardList" },
  { href: "/learning", key: "activities", icon: "Puzzle" },
  { href: "/assistant", key: "assistant", icon: "Bot" },
  { href: "/children", key: "profile", icon: "Baby" },
];
