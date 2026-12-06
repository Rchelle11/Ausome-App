# LittleSteps platform expansion — implementation plan

Status: plan agreed in phases; each phase ships separately after tests.

## 1. What already exists (reuse, do not duplicate)

| Requested | Already in the app | Decision |
|---|---|---|
| users, roles | `users` (app_role parent/therapist/reviewer/admin, subscription_tier) | Reuse. Plan tiers migrate to `free` / `plus` (see Phase 4). |
| child profiles, caregivers | `child_profiles`, `caregiver_permissions` (area-level view/edit) | Reuse. |
| condition records | `child_profiles.reported_diagnosis` (free text) | Add `child_diagnosis_profiles` (one row per condition + status). Free text kept as legacy notes. |
| milestones, observations, sensory, food, behavior/ABC, therapy, sleep, health, journal | all present (`developmental_milestones`, `milestone_observations`, `sensory_*`, `food_records`, `feeding_observations`, `behavior_events`, `abc_observations`, `calming_strategies`, `therapy_*`, `sleep_records`, `health_records`, `daily_journals`) | Reuse as is. |
| development guide | `developmental_guide_*`, `parent_observation_*`, `observation_summaries`, `content_review_records` | Done. |
| CalmSteps | `/calmsteps`, guides, ABC, calming strategies | Keep; no changes to its safety rules. |
| Parent Circle | `community_*` tables, moderation, reports, blocks, groups, saved posts | Reuse. Add plan gating (Phase 4). |
| specialist directory | `specialists`, `specialist_categories`, `specialist_credentials`, `specialist_verifications`, `specialist_clinics`, `clinic_locations`, `specialist_services`, `specialist_availability`, `specialist_favorites` | Reuse these instead of the proposed `professional_*` tables. |
| community "Professional Corner" badge | `professional_profiles`, `professional_verifications` (Parent Circle) | Keep for now; Phase 5 links the badge to a verified specialist listing so there is one verification path. |
| appointment requests | `appointment_requests`, `appointments`, `consultation_records` | Extend with real time slots (Phase 2). |
| record sharing with professionals | `child_record_shares`, `shared_record_permissions`, `professional_notes`, `professional_access_logs` | Done. |
| notifications | `notifications` (in-app) | Extend kinds + preferences (Phase 3). |
| audit | `audit_logs`, `audit_trigger()` | Reuse. |
| PWA | `manifest.ts`, `public/sw.js`, `/offline` | Improve (Phase 1). |
| admin | `/admin` with users, content, community, specialists, guide | Extend (Phase 5). |

## 2. What is new

- **Phase 1:**
  - navigation (Home, My Child, Activities, Community, Specialists, More);
  - condition records;
  - public "Join the Professional Network" page;
  - 5-step professional registration with drafts;
  - "Additional information required" status;
  - General Pediatrician and Physical Therapist categories;
  - PWA polish.
- **Phase 2:**
  - bookable availability with breaks and blocked dates;
  - parent booking flow with live free slots;
  - double-booking protection;
  - status history;
  - professional schedule dashboard.
- **Phase 3:** LittleSteps Messages (conversations, participants, messages, attachments, read receipts, reports), Realtime, unread counts, notification centre and preferences.
- **Phase 4:**
  - Free / Plus plans (₱199 monthly, ₱1,999 yearly);
  - pricing and upgrade pages;
  - billing history and cancellation;
  - server-verified payment webhooks (modular provider);
  - premium gates for Parent Circle, messaging, booking and advanced reports.
- **Phase 5:**
  - admin analytics (users, children, subscriptions, MRR, professionals, appointments, community);
  - recruitment CRM and Founding Professional programme;
  - support requests;
  - data export and account deletion;
  - security and performance pass.

## 3. Database changes

| Phase | Change |
|---|---|
| 1 | `child_diagnosis_profiles` (child, condition, status, assessment date, professional, clinic, notes, document). RLS through `has_child_access(child, 'profile')`. No AI writes. |
| 1 | `specialists` gains `professional_title`, `public_email`, `registration_step`; status gains `needs_info`. New categories. |
| 2 | `specialist_schedule` (slot length, buffer, online/in-person, lead time); `specialist_availability` reused for weekly hours; `specialist_breaks`; `specialist_blocked_dates`. `appointment_requests` gains `starts_at` / `ends_at` / `slot_range`; `appointment_status_history`. Exclusion constraint (`btree_gist`) stops two *confirmed* bookings overlapping for one professional; booking goes through a `book_slot()` function that locks the professional's row and rechecks the slot. |
| 3 | `conversations`, `conversation_participants`, `messages`, `message_attachments`, `message_read_receipts`, `message_reports`, `notification_preferences`. Realtime publication on `messages` (RLS still applies). |
| 4 | `subscriptions`, `payment_records`, `payment_events` (raw webhook log, idempotent by provider event id). `users.subscription_tier` becomes derived: only the webhook handler (service role) can change it. |
| 5 | `professional_recruitment_leads`, `professional_recruitment_notes`, `support_requests`, `data_requests`. |

## 4. Security

- **Access control:** RLS on every new table, and every privileged change goes through a checked `security definer` function.
- **Payments:** premium access is set only by a server-side webhook after signature verification, never by the browser.
- **Child records:** these stay free forever. Gates apply to new Plus features only.
- **Privacy:** messages are visible only to participants. Admins can read a conversation only through a reported message, and that is logged.
- **Bookings:** no slot is confirmed until the professional confirms it, and the database rejects overlapping confirmed bookings.
- **No fakes:**
  - no invented professionals, ratings, schedules or payment confirmations;
  - payment stays "not connected" until provider keys are set.
- **AI limits:** AI never assigns conditions, diagnoses or behavioral functions.

## 5. Native apps

The PWA is installable but is not an App Store or Play Store app. The later path is a Capacitor wrapper around the same Next.js app, with server actions kept on Vercel. Store review, push notification setup and store accounts are separate work.

## 6. Decisions (from the product owner)

- Payment provider: **PayMongo**, behind a provider interface so it can be swapped.
- Child profiles: **Free 3, Plus 10**. Existing Premium/Family users move to Plus. Existing children are never hidden or locked.
- Parent Circle: **reading is free**; posting, commenting, reacting and groups need Plus. Existing posts stay.
