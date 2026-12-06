import { notFound } from "next/navigation";
import { canEdit, getSession, signedUrl, type Child } from "@/lib/session";
import { ageFromBirthday, formatDate } from "@/lib/utils";
import { siteUrl } from "@/lib/env";
import { TabPanels } from "@/components/TabPanels";
import { ChildForm } from "@/components/children/ChildForm";
import { PreferenceGroup } from "@/components/children/Preferences";
import { PhotoUploader } from "@/components/children/PhotoUploader";
import { Sharing } from "@/components/children/Sharing";
import { RecordManager } from "@/components/records/RecordManager";
import { Badge } from "@/components/ui";
import { Conditions, type ConditionRow } from "@/components/children/Conditions";
import { DeleteChild } from "./DeleteChild";

export const metadata = { title: "Child profile" };

export default async function ChildPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const { tab } = await searchParams;
  const { supabase, user, profile } = await getSession();
  const lang = profile.language;
  const { data } = await supabase.from("child_profiles").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const child = data as Child;
  const isOwner = child.owner_id === user.id;
  const [prefs, medical, perms, photo, editProfile, editHealth, conditions, docs] = await Promise.all([
    supabase.from("child_preferences").select("id,kind,category,value").eq("child_id", id).order("created_at"),
    supabase.from("child_medical_records").select("*").eq("child_id", id).order("created_at", { ascending: false }),
    isOwner ? supabase.from("caregiver_permissions").select("*").eq("child_id", id).order("created_at", { ascending: false }) : Promise.resolve({ data: [] }),
    signedUrl(child.photo_path),
    canEdit(child, "profile"),
    canEdit(child, "health"),
    supabase.from("child_diagnosis_profiles").select("id,condition,other_label,info_status,assessment_date,professional_name,clinic_name,notes,document_id,document:uploaded_documents(file_name)").eq("child_id", id).order("created_at"),
    supabase.from("uploaded_documents").select("id,file_name").eq("child_id", id).order("created_at", { ascending: false }).limit(100),
  ]);
  const p = prefs.data ?? [];

  const tabs = [
    { value: "profile", label: "Profile", content: editProfile ? <div className="card"><ChildForm child={child as never} /></div> : (
      <div className="card space-y-3 text-sm">
        {(["communication_abilities", "developmental_history", "developmental_goals", "current_therapies", "parent_notes"] as const).map((k) => child[k] && <div key={k}><p className="text-xs text-muted">{k.replace(/_/g, " ")}</p><p className="whitespace-pre-wrap">{child[k]}</p></div>)}
      </div>
    ) },
    { value: "conditions", label: lang === "fil" ? "Mga kondisyon" : "Conditions", content: <Conditions childId={id} lang={lang} canEdit={editProfile} rows={(conditions.data ?? []) as unknown as ConditionRow[]} docs={docs.data ?? []} legacy={child.reported_diagnosis} /> },
    { value: "likes", label: "Likes", content: <PreferenceGroup kind="like" childId={id} prefs={p} canEdit={editProfile} /> },
    { value: "dislikes", label: "Dislikes & sensitivities", content: <PreferenceGroup kind="dislike" childId={id} prefs={p} canEdit={editProfile} /> },
    { value: "helps", label: "What helps", content: <PreferenceGroup kind="helps" childId={id} prefs={p} canEdit={editProfile} /> },
    { value: "medical", label: "Medical & allergies", content: <RecordManager moduleKey="allergies" childId={id} records={(medical.data ?? []) as never} canEdit={editHealth} /> },
    ...(isOwner ? [{ value: "sharing", label: "Sharing", content: <Sharing childId={id} perms={(perms.data ?? []) as never} origin={siteUrl} /> }] : []),
  ];

  return (
    <div>
      <div className="card mb-6 flex flex-col gap-4 sm:flex-row sm:items-center">
        <PhotoUploader childId={id} name={child.name} url={photo} canEdit={editProfile} />
        <div className="flex-1">
          <h1 className="h1">{child.name}</h1>
          <p className="text-sm text-muted">{ageFromBirthday(child.birthday).label} old · born {formatDate(child.birthday)}</p>
          <div className="mt-2 flex flex-wrap gap-1">
            {child.is_demo && <Badge tone="amber">Demo data</Badge>}
            {!isOwner && <Badge tone="sky">Shared with you</Badge>}
            {child.reported_diagnosis && <Badge tone="lavender">Parent-reported: {child.reported_diagnosis}</Badge>}
            {child.pediatrician_name && <Badge tone="sage">Pediatrician: {child.pediatrician_name}</Badge>}
          </div>
        </div>
        {isOwner && <DeleteChild id={id} name={child.name} />}
      </div>
      <TabPanels tabs={tabs} initial={tab} />
    </div>
  );
}
