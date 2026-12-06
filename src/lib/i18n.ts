export type Lang = "en" | "fil";

const dict = {
  en: {
    dashboard: "Dashboard", children: "My Children", milestones: "Milestones", communication: "Speech & Communication",
    sensory: "Sensory Profile", feeding: "Eating & Feeding", calmsteps: "CalmSteps", routines: "Daily Routine",
    emotions: "Emotions", learning: "Learning Activities", dailyLiving: "Daily Living", sleepHealth: "Sleep & Health",
    therapy: "Therapy", assistant: "Ask AI", learn: "Parent Learning", reports: "Reports", settings: "Settings", forYou: "For You", helpNow: "What to do?", community: "Parent Circle", helpShort: "Help", journal: "Daily journal", menu: "Menu", development: "Understanding Development", specialists: "Find a Specialist", proPortal: "Professional portal", collapse: "Collapse menu", expand: "Expand menu",
    groupHard: "When it's hard", groupDaily: "Every day", groupGrowth: "Growth & skills", groupYou: "For you", groupAccount: "Account",
    hardMomentTitle: "Having a hard moment?", hardMomentHint: "Hitting, tantrums, crying, meltdowns — quick, calm steps.", quickLog: "Quick log",
    home: "Home", tracker: "Tracker", activities: "Activities", profile: "Profile", more: "More", myChild: "My Child", communityShort: "Community", specialistsShort: "Specialists", groupMore: "More", messages: "Messages", notifications: "Notifications", billing: "Plan & billing", support: "Help & support",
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
    therapy: "Therapy", assistant: "Magtanong sa AI", learn: "Pag-aaral ng Magulang", reports: "Mga Ulat", settings: "Mga Setting", forYou: "Para sa Iyo", helpNow: "Ano ang gagawin?", community: "Parent Circle", helpShort: "Tulong", journal: "Talaarawan", menu: "Menu", development: "Pag-unawa sa Development", specialists: "Maghanap ng Espesyalista", proPortal: "Professional portal", collapse: "Itago ang menu", expand: "Ipakita ang menu",
    groupHard: "Kapag mahirap ang sandali", groupDaily: "Araw-araw", groupGrowth: "Paglaki at kasanayan", groupYou: "Para sa iyo", groupAccount: "Account",
    hardMomentTitle: "Mahirap ba ang sandali ngayon?", hardMomentHint: "Nanghahampas, nagtatantrum, umiiyak, meltdown — mabilis at mahinahong hakbang.", quickLog: "Mabilisang tala",
    home: "Home", tracker: "Tracker", activities: "Aktibidad", profile: "Profile", more: "Iba pa", myChild: "Anak Ko", communityShort: "Komunidad", specialistsShort: "Espesyalista", groupMore: "Iba pa", messages: "Mga Mensahe", notifications: "Mga Abiso", billing: "Plan at bayad", support: "Tulong at suporta",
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
