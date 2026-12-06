import type { ReactNode } from "react";
import { AppShell } from "@/components/shell/AppShell";
import { getChildren, getSession, signedUrl } from "@/lib/session";
import { ageFromBirthday } from "@/lib/utils";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const { profile, appUser, user } = await getSession();
  const { supabase } = await getSession();
  const [{ children: kids, active }, { data: pro }, { data: unreadMsgs }, { count: unreadNotifs }] = await Promise.all([
    getChildren(),
    supabase.from("specialists").select("id").eq("user_id", user.id).maybeSingle(),
    supabase.rpc("my_unread_messages"),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", user.id).is("read_at", null).neq("kind", "message")
      .or(`due_at.is.null,due_at.lte.${new Date().toISOString()}`),
  ]);
  const msgCount = ((unreadMsgs ?? []) as { unread: number }[]).filter((u) => u.unread > 0).length;
  const items = await Promise.all(kids.map(async (c) => ({
    id: c.id, name: c.name, ageLabel: ageFromBirthday(c.birthday).label, photoUrl: await signedUrl(c.photo_path), shared: c.owner_id !== user.id,
  })));
  return (
    <AppShell lang={profile.language} items={items} activeId={active?.id ?? null} isAdmin={appUser.app_role === "admin" || appUser.app_role === "reviewer"} isPro={!!pro} unread={{ messages: msgCount, notifications: unreadNotifs ?? 0 }} displayName={profile.display_name || appUser.email}>
      {children}
    </AppShell>
  );
}
