export type Lang = "en" | "fil";

const dict = {
  en: {
    dashboard: "Dashboard", children: "My Children", milestones: "Milestones", communication: "Speech & Communication",
    sensory: "Sensory Profile", feeding: "Eating & Feeding", calmsteps: "CalmSteps", routines: "Daily Routine",
    emotions: "Emotions", learning: "Learning Activities", dailyLiving: "Daily Living", sleepHealth: "Sleep & Health",
    therapy: "Therapy", assistant: "AI Assistant", learn: "Parent Learning", reports: "Reports", settings: "Settings", play: "Play", forYou: "For You", helpNow: "What to do?",
    home: "Home", tracker: "Tracker", activities: "Activities", profile: "Profile", more: "More",
    goodMorning: "Good morning", goodAfternoon: "Good afternoon", goodEvening: "Good evening",
    todayOverview: "Today's overview", recentAchievements: "Recent achievements", upcoming: "Upcoming appointments",
    recentObservations: "Recent observations", recommended: "Suggested activities", reminders: "Reminders",
    timeline: "Recent activity", quickActions: "Quick actions", add: "Add", save: "Save", cancel: "Cancel",
    edit: "Edit", delete: "Delete", search: "Search", noChild: "Add your first child to get started",
    addChild: "Add a child", signOut: "Sign out", language: "Language", admin: "Admin",
    disclaimer: "LittleSteps supports observation and learning. It does not diagnose, prescribe therapy, or replace your pediatrician or therapists.",
  },
  fil: {
    dashboard: "Dashboard", children: "Mga Anak Ko", milestones: "Mga Milestone", communication: "Pagsasalita at Komunikasyon",
    sensory: "Sensory Profile", feeding: "Pagkain", calmsteps: "CalmSteps", routines: "Pang-araw-araw na Gawain",
    emotions: "Damdamin", learning: "Mga Aktibidad sa Pag-aaral", dailyLiving: "Pang-araw-araw na Kasanayan", sleepHealth: "Tulog at Kalusugan",
    therapy: "Therapy", assistant: "AI Assistant", learn: "Pag-aaral ng Magulang", reports: "Mga Ulat", settings: "Mga Setting", play: "Laro", forYou: "Para sa Iyo", helpNow: "Ano ang gagawin?",
    home: "Home", tracker: "Tracker", activities: "Aktibidad", profile: "Profile", more: "Iba pa",
    goodMorning: "Magandang umaga", goodAfternoon: "Magandang hapon", goodEvening: "Magandang gabi",
    todayOverview: "Buod ngayong araw", recentAchievements: "Mga bagong tagumpay", upcoming: "Mga paparating na appointment",
    recentObservations: "Mga bagong obserbasyon", recommended: "Mga mungkahing aktibidad", reminders: "Mga paalala",
    timeline: "Kamakailang aktibidad", quickActions: "Mabilisang aksyon", add: "Magdagdag", save: "I-save", cancel: "Kanselahin",
    edit: "I-edit", delete: "Burahin", search: "Maghanap", noChild: "Magdagdag ng anak para makapagsimula",
    addChild: "Magdagdag ng anak", signOut: "Mag-sign out", language: "Wika", admin: "Admin",
    disclaimer: "Tumutulong ang LittleSteps sa pagmamasid at pag-aaral. Hindi ito nagdi-diagnose, nagrereseta ng therapy, o pumapalit sa inyong pediatrician o mga therapist.",
  },
} as const;

export type DictKey = keyof (typeof dict)["en"];
export function t(lang: Lang, key: DictKey): string {
  return dict[lang]?.[key] ?? dict.en[key];
}
export function getDict(lang: Lang) {
  return dict[lang] ?? dict.en;
}
