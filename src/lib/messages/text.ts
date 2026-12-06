export const SAFETY_NOTICE = {
  en: "LittleSteps Messages is for general communication and appointment coordination. It is not an emergency service or a replacement for medical consultation.",
  fil: "Ang LittleSteps Messages ay para sa pangkalahatang komunikasyon at pag-aayos ng appointment. Hindi ito serbisyong pang-emergency at hindi kapalit ng medikal na konsultasyon.",
};

export const REPORT_REASONS = [
  { key: "harassment", en: "Harassment or bullying", fil: "Panliligalig o pambu-bully" },
  { key: "spam", en: "Spam or selling", fil: "Spam o pagbebenta" },
  { key: "inappropriate", en: "Inappropriate content", fil: "Hindi angkop na nilalaman" },
  { key: "unsafe_advice", en: "Unsafe advice", fil: "Mapanganib na payo" },
  { key: "privacy", en: "Privacy concern", fil: "Alalahanin sa privacy" },
  { key: "other", en: "Something else", fil: "Iba pa" },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]["key"];

export const NOTIF_KINDS: Record<string, { en: string; fil: string; emoji: string }> = {
  message: { en: "Messages", fil: "Mensahe", emoji: "💬" },
  appointment: { en: "Appointments", fil: "Appointment", emoji: "📅" },
  community: { en: "Parent Circle", fil: "Parent Circle", emoji: "🤝" },
  subscription: { en: "Subscription", fil: "Subscription", emoji: "⭐" },
  verification: { en: "Verification", fil: "Beripikasyon", emoji: "✅" },
  reminder: { en: "Reminders", fil: "Paalala", emoji: "⏰" },
  invite: { en: "Invites", fil: "Imbitasyon", emoji: "✉️" },
  system: { en: "LittleSteps", fil: "LittleSteps", emoji: "🔔" },
};

export function shortTime(iso: string, lang: "en" | "fil") {
  const d = new Date(iso);
  const sameDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(d) === new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
  return new Intl.DateTimeFormat(lang === "fil" ? "fil-PH" : "en-PH", sameDay
    ? { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" }
    : { timeZone: "Asia/Manila", month: "short", day: "numeric" }).format(d);
}
