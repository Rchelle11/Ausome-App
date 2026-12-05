import {
  LayoutDashboard, Baby, Flag, MessageCircle, Sparkles, Utensils, Heart, CalendarCheck, Smile, Puzzle, Shirt, Moon,
  Stethoscope, Bot, BookOpen, FileText, Settings, Home, ClipboardList, Shield, type LucideProps,
} from "lucide-react";

const ICONS = { LayoutDashboard, Baby, Flag, MessageCircle, Sparkles, Utensils, Heart, CalendarCheck, Smile, Puzzle, Shirt, Moon, Stethoscope, Bot, BookOpen, FileText, Settings, Home, ClipboardList, Shield };

export function Icon({ name, ...props }: { name: string } & LucideProps) {
  const C = ICONS[name as keyof typeof ICONS] ?? Sparkles;
  return <C aria-hidden {...props} />;
}
