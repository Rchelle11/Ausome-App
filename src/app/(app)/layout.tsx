import type { ReactNode } from "react";
import { AppShell } from "@/components/shell/AppShell";
import { getChildren, getSession, signedUrl } from "@/lib/session";
import { ageFromBirthday } from "@/lib/utils";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const { profile, appUser, user } = await getSession();
  const { children: kids, active } = await getChildren();
  const items = await Promise.all(kids.map(async (c) => ({
    id: c.id, name: c.name, ageLabel: ageFromBirthday(c.birthday).label, photoUrl: await signedUrl(c.photo_path), shared: c.owner_id !== user.id,
  })));
  return (
    <AppShell lang={profile.language} items={items} activeId={active?.id ?? null} isAdmin={appUser.app_role === "admin" || appUser.app_role === "reviewer"} displayName={profile.display_name || appUser.email}>
      {children}
    </AppShell>
  );
}
