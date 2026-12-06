import Link from "next/link";
import { notFound } from "next/navigation";
import { getCommunity, hydratePosts, POST_SELECT, specialistLinks, timeAgo, type RawPost } from "@/lib/community/data";
import { PostCard } from "@/components/community/PostCard";
import { Comments, type CommentView } from "@/components/community/Comments";
import type { Profession } from "@/lib/community/text";
import { CommunityShell, JoinScreen } from "../../_ui";

export const metadata = { title: "Post" };

type RawComment = {
  id: string; body: string; status: string; moderation_note: string | null; is_seed: boolean; author_id: string; created_at: string; edited_at: string | null;
  author: { display_name: string; professional: { profession: Profession; status: string } | { profession: Profession; status: string }[] | null } | null;
  reactions: { kind: "love" | "hug" | "helpful"; user_id: string }[] | null;
};

export default async function PostPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ edit?: string }> }) {
  const { id } = await params;
  const { edit } = await searchParams;
  const { supabase, member, user, profile, t, fil, suspended, hasPlus } = await getCommunity();
  if (!member) return <JoinScreen />;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const [{ data: raw }, { data: rawComments }, { data: categories }] = await Promise.all([
    supabase.from("community_posts").select(POST_SELECT).eq("id", id).maybeSingle(),
    supabase.from("community_comments")
      .select("id,body,status,moderation_note,is_seed,author_id,created_at,edited_at,author:community_members(display_name,professional:professional_profiles(profession,status)),reactions:community_reactions(kind,user_id)")
      .eq("post_id", id).order("created_at"),
    supabase.from("community_categories").select("id,slug,name_en,name_fil,emoji").order("sort_order"),
  ]);
  if (!raw) notFound();
  const [post] = await hydratePosts([raw as unknown as RawPost]);

  const commentRows = (rawComments ?? []) as unknown as RawComment[];
  const links = await specialistLinks([...new Set(commentRows.map((c) => c.author_id))]);
  const comments: CommentView[] = commentRows.map((c) => {
    const pro = Array.isArray(c.author?.professional) ? c.author?.professional[0] : c.author?.professional;
    const counts = { love: 0, helpful: 0 };
    const mine: ("love" | "hug" | "helpful")[] = [];
    for (const r of c.reactions ?? []) {
      if (r.kind === "love" || r.kind === "helpful") counts[r.kind] += 1;
      if (r.user_id === user.id) mine.push(r.kind);
    }
    return {
      id: c.id, body: c.body, status: c.status, note: c.moderation_note, isSeed: c.is_seed, authorId: c.author_id, isMine: c.author_id === user.id,
      authorName: c.author?.display_name ?? "Member", profession: pro?.status === "verified" ? pro.profession : null,
      specialistId: pro?.status === "verified" ? links.get(c.author_id)?.specialistId ?? null : null,
      founding: pro?.status === "verified" ? links.get(c.author_id)?.founding ?? false : false,
      when: timeAgo(c.created_at, fil), edited: !!c.edited_at, counts, mine,
    };
  });
  // Verified professionals' answers first, then most helpful, then oldest
  if (post.type === "question") comments.sort((a, b) => Number(!!b.profession) - Number(!!a.profession) || b.counts.helpful - a.counts.helpful);

  const closed = post.status !== "published"
    ? (fil ? "Hindi pa puwedeng magkomento habang sinusuri ang post." : "Comments are closed while the post is being reviewed.")
    : suspended ? (fil ? "Naka-pause ang pag-post mo sa ngayon." : "Your posting is paused for now.")
    : !hasPlus ? (fil ? "Libre ang pagbasa. Kailangan ang Plus para mag-comment (Settings → Plan)." : "Reading is free. Commenting needs Plus (see Plan & billing).") : undefined;

  return (
    <CommunityShell tab={null}>
      <Link href={post.group ? `/community/groups/${post.group.slug}` : post.type === "question" ? "/community/questions" : post.type === "professional" ? "/community/professionals" : "/community"} className="btn-ghost mb-2 -ml-3">← {t.back}</Link>
      <div className="space-y-5">
        <PostCard post={{ ...post, when: timeAgo(post.createdAt, fil) }} lang={profile.language} t={t} detail startEditing={edit === "1"} categories={categories ?? []} canInteract={!suspended} />
        <Comments postId={post.id} comments={comments} lang={profile.language} t={t} isQuestion={post.type === "question"} canComment={!closed} closedReason={closed} />
      </div>
    </CommunityShell>
  );
}
