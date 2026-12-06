"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "./records";

const uuid = z.string().uuid();
const time = z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Enter a time");
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a date");

async function ctx() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("parent_profiles").select("language").eq("user_id", user.id).maybeSingle();
  return { supabase, user, fil: data?.language === "fil" };
}
const NOT_SIGNED_IN = { ok: false as const, error: "Please sign in again." };

function friendly(message: string, fil: boolean): string {
  const m: [RegExp, string, string][] = [
    [/PLUS_REQUIRED/, "This is part of LittleSteps Plus. Upgrade to book, message and share records with professionals.", "Kasama ito sa LittleSteps Plus. Mag-upgrade para mag-book, mag-message at magbahagi ng records sa propesyonal."],
    [/SLOT_UNAVAILABLE/, "Sorry, that time was just taken or is no longer free. Please choose another time.", "Paumanhin, may nakakuha na o hindi na bakante ang oras na iyan. Pumili ng ibang oras."],
    [/BOOKING_NOT_AVAILABLE/, "This professional isn't taking online bookings right now.", "Hindi tumatanggap ng online booking ang propesyonal na ito ngayon."],
    [/CANNOT_BOOK_SELF/, "You can't book your own schedule.", "Hindi mo puwedeng i-book ang sarili mong schedule."],
    [/TOO_MANY_PENDING/, "You have 5 bookings waiting for confirmation. Please wait for a reply or cancel one first.", "May 5 booking kang naghihintay ng kumpirmasyon. Hintayin muna o kanselahin ang isa."],
    [/INVALID_STATUS|INVALID_ACTION/, "That change isn't possible for this booking anymore. Please refresh.", "Hindi na puwede ang pagbabagong iyan. I-refresh ang page."],
    [/TIME_REQUIRED/, "Please choose a time.", "Pumili ng oras."],
    [/TIME_PASSED/, "That time has already passed.", "Lumipas na ang oras na iyan."],
    [/MESSAGE_REQUIRED/, "Please tell the parent why you are cancelling.", "Sabihin sa magulang kung bakit ka nagkakansela."],
    [/INVALID_DOCUMENT/, "That file can't be used.", "Hindi magagamit ang file na iyan."],
    [/duplicate key/, "That date is already blocked.", "Naka-block na ang petsang iyan."],
    [/row-level security|Forbidden|permission denied/i, "You don't have permission to do this.", "Wala kang pahintulot para dito."],
  ];
  for (const [re, e, f] of m) if (re.test(message)) return fil ? f : e;
  return fil ? "May nangyaring mali. Subukan ulit." : "Something went wrong. Please try again.";
}
const done = () => { revalidatePath("/pro", "layout"); revalidatePath("/specialists", "layout"); revalidatePath("/dashboard"); };

async function mySpecialist(c: NonNullable<Awaited<ReturnType<typeof ctx>>>) {
  const { data } = await c.supabase.from("specialists").select("id").eq("user_id", c.user.id).maybeSingle();
  return data?.id as string | undefined;
}

// ---------------------------------------------------------------------------
// Professional schedule
// ---------------------------------------------------------------------------
const settingsSchema = z.object({
  enabled: z.boolean(),
  slot_minutes: z.coerce.number().int().min(15).max(240),
  buffer_minutes: z.coerce.number().int().min(0).max(120),
  min_notice_hours: z.coerce.number().int().min(0).max(336),
  max_days_ahead: z.coerce.number().int().min(1).max(180),
  fee_in_person: z.coerce.number().min(0).max(1_000_000).nullable(),
  fee_online: z.coerce.number().min(0).max(1_000_000).nullable(),
  online_instructions: z.string().trim().max(500).transform((v) => v || null),
  cancellation_policy: z.string().trim().max(1000).transform((v) => v || null),
});
export async function saveBookingSettings(input: z.input<typeof settingsSchema>): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const p = settingsSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const id = await mySpecialist(c); if (!id) return { ok: false, error: "Create your listing first." };
  const { error } = await c.supabase.from("specialist_booking_settings").upsert({ specialist_id: id, ...p.data });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done(); return { ok: true };
}

export async function addBreak(input: { weekday: number | null; start_time: string; end_time: string; label?: string }): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const p = z.object({ weekday: z.number().int().min(0).max(6).nullable(), start_time: time, end_time: time, label: z.string().trim().max(60).optional() })
    .refine((v) => v.end_time > v.start_time, "End time must be after start time").safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const id = await mySpecialist(c); if (!id) return { ok: false, error: "Create your listing first." };
  const { error } = await c.supabase.from("specialist_breaks").insert({ specialist_id: id, ...p.data, label: p.data.label || null });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done(); return { ok: true };
}
export async function deleteBreak(id: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid" };
  const { error } = await c.supabase.from("specialist_breaks").delete().eq("id", id);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done(); return { ok: true };
}
export async function addBlockedDate(input: { blocked_on: string; reason?: string }): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const p = z.object({ blocked_on: date, reason: z.string().trim().max(120).optional() }).safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const id = await mySpecialist(c); if (!id) return { ok: false, error: "Create your listing first." };
  const { error } = await c.supabase.from("specialist_blocked_dates").insert({ specialist_id: id, blocked_on: p.data.blocked_on, reason: p.data.reason || null });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done(); return { ok: true };
}
export async function deleteBlockedDate(id: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid" };
  const { error } = await c.supabase.from("specialist_blocked_dates").delete().eq("id", id);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done(); return { ok: true };
}

// ---------------------------------------------------------------------------
// Slots and bookings
// ---------------------------------------------------------------------------
export type Slot = { starts_at: string; ends_at: string; mode: "in_person" | "online"; clinic_id: string | null };

export async function getOpenSlots(specialistId: string, from: string, to: string, mode: "in_person" | "online" | null): Promise<ActionResult<Slot[]>> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (!uuid.safeParse(specialistId).success || !date.safeParse(from).success || !date.safeParse(to).success) return { ok: false, error: "Invalid" };
  const { data, error } = await c.supabase.rpc("specialist_open_slots", { p_specialist: specialistId, p_from: from, p_to: to, p_mode: mode });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  return { ok: true, data: (data ?? []) as Slot[] };
}

const bookSchema = z.object({
  specialist_id: uuid,
  child_id: uuid,
  starts_at: z.string().datetime({ offset: true }),
  mode: z.enum(["in_person", "online"]),
  service: z.string().trim().max(40).optional(),
  child_label: z.string().trim().min(1, "Enter a nickname for your child").max(40),
  concerns: z.array(z.enum(["autism_assessment", "autism_support", "speech_delay", "developmental_delay", "behavior", "sensory", "feeding", "other"])).max(8),
  reason: z.string().trim().min(3, "Please say briefly why you are booking").max(1500),
  document_id: uuid.nullable().optional(),
});
export async function bookSlot(input: z.input<typeof bookSchema>): Promise<ActionResult<{ id: string }>> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const p = bookSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const v = p.data;
  const { data, error } = await c.supabase.rpc("book_slot", {
    p_specialist: v.specialist_id, p_child: v.child_id, p_starts_at: v.starts_at, p_mode: v.mode, p_service: v.service ?? null,
    p_child_label: v.child_label, p_concerns: v.concerns, p_reason: v.reason, p_document: v.document_id ?? null,
  });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done();
  return { ok: true, data: { id: data as string } };
}

const ACTIONS = ["confirm", "decline", "propose", "accept_reschedule", "decline_reschedule", "cancel", "complete", "no_show", "accept_alternative", "request_reschedule"] as const;
export type BookingAction = (typeof ACTIONS)[number];
export async function updateBooking(id: string, action: BookingAction, message?: string, startsAt?: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const p = z.object({ id: uuid, action: z.enum(ACTIONS), message: z.string().trim().max(1000).optional(), startsAt: z.string().datetime({ offset: true }).optional() })
    .safeParse({ id, action, message, startsAt });
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const { error } = await c.supabase.rpc("booking_update", { p_booking: id, p_action: action, p_message: message ?? null, p_starts_at: startsAt ?? null });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done(); return { ok: true };
}
