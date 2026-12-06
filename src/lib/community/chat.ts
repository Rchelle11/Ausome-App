/** Group chat rows, shared by the server page and the client chat. */
export type ChatMsg = {
  id: string; author_id: string; kind: "text" | "joined" | "left"; body: string;
  status: "published" | "removed"; deleted_at: string | null; created_at: string; name: string;
};

export const CHAT_SELECT = "id,author_id,kind,body,status,deleted_at,created_at,author:community_members(display_name)";
export type ChatRow = Omit<ChatMsg, "name"> & { author?: { display_name: string } | { display_name: string }[] | null };
export const toChatMsg = (r: ChatRow): ChatMsg => {
  const a = Array.isArray(r.author) ? r.author[0] : r.author;
  const { author: _drop, ...rest } = r;
  void _drop;
  return { ...rest, name: a?.display_name ?? "Member" };
};
