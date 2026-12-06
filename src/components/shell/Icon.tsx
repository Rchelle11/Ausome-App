import {
  Users, Sprout, UserSearch, Briefcase,
  LayoutDashboard, Baby, Flag, MessageCircle, Sparkles, Utensils, Heart, CalendarCheck, Smile, Puzzle, Shirt, Moon,
  Stethoscope, Bot, BookOpen, FileText, Settings, Home, ClipboardList, Shield, HeartHandshake, Compass, Bell, Star, LifeBuoy, UserRound, CalendarDays, Clock, BadgeCheck, Building2, FolderOpen, BarChart3, UserCog, type LucideProps,
} from "lucide-react";

const ICONS = { LayoutDashboard, Baby, Flag, MessageCircle, Sparkles, Utensils, Heart, CalendarCheck, Smile, Puzzle, Shirt, Moon, Stethoscope, Bot, BookOpen, FileText, Settings, Home, ClipboardList, Shield, HeartHandshake, Compass, Users, Sprout, UserSearch, Briefcase, Bell, Star, LifeBuoy, UserRound, CalendarDays, Clock, BadgeCheck, Building2, FolderOpen, BarChart3, UserCog };

export function Icon({ name, ...props }: { name: string } & LucideProps) {
  const C = ICONS[name as keyof typeof ICONS] ?? Sparkles;
  return <C aria-hidden {...props} />;
}
